<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use App\Models\TicketComment;
use Illuminate\Foundation\Testing\RefreshDatabase;

class CommentTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected User $admin;
    protected string $userToken;
    protected string $adminToken;
    protected Client $client;
    protected Ticket $ticket;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        $this->admin = User::factory()->create([
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->userToken = app(\App\Services\JwtService::class)->generateToken($this->user);
        $this->adminToken = app(\App\Services\JwtService::class)->generateToken($this->admin);

        $this->client = Client::factory()->create();

        $this->ticket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->user->id,
        ]);
    }

    public function test_can_list_comments(): void
    {
        TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'Test comment 1',
        ]);

        TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'Test comment 2',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->getJson('/api/v1/comments');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
                'meta' => ['current_page', 'per_page', 'total', 'last_page'],
            ]);
    }

    public function test_can_filter_comments_by_ticket(): void
    {
        $otherTicket = Ticket::factory()->create(['client_id' => $this->client->id]);

        TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'Comment on ticket 1',
        ]);

        TicketComment::create([
            'ticket_id' => $otherTicket->id,
            'user_id' => $this->user->id,
            'content' => 'Comment on ticket 2',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->getJson("/api/v1/comments?ticket_id={$this->ticket->id}");

        $response->assertStatus(200);
        $this->assertCount(1, $response->json('data'));
    }

    public function test_can_view_single_comment(): void
    {
        $comment = TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'Test comment',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->getJson("/api/v1/comments/{$comment->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'content' => 'Test comment',
                ],
            ]);
    }

    public function test_can_create_comment(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->postJson('/api/v1/comments', [
                'ticket_id' => $this->ticket->id,
                'content' => 'New comment content',
                'is_internal_note' => false,
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'content' => 'New comment content',
                    'is_internal_note' => false,
                ],
            ]);

        $this->assertDatabaseHas('ticket_comments', [
            'ticket_id' => $this->ticket->id,
            'content' => 'New comment content',
        ]);
    }

    public function test_can_create_internal_note(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->postJson('/api/v1/comments', [
                'ticket_id' => $this->ticket->id,
                'content' => 'Internal note for agents only',
                'is_internal_note' => true,
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'is_internal_note' => true,
                ],
            ]);
    }

    public function test_create_comment_requires_ticket_id(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->postJson('/api/v1/comments', [
                'content' => 'New comment content',
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['ticket_id']);
    }

    public function test_create_comment_requires_content(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->postJson('/api/v1/comments', [
                'ticket_id' => $this->ticket->id,
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['content']);
    }

    public function test_create_comment_requires_valid_ticket(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->postJson('/api/v1/comments', [
                'ticket_id' => '00000000-0000-0000-0000-000000000000',
                'content' => 'Comment content',
            ]);

        $response->assertStatus(422);
    }

    public function test_can_update_comment(): void
    {
        $comment = TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'Original content',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->putJson("/api/v1/comments/{$comment->id}", [
                'content' => 'Updated content',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'content' => 'Updated content',
                ],
            ]);
    }

    public function test_can_update_internal_note_flag(): void
    {
        $comment = TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'Some content',
            'is_internal_note' => false,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->putJson("/api/v1/comments/{$comment->id}", [
                'is_internal_note' => true,
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('ticket_comments', [
            'id' => $comment->id,
            'is_internal_note' => true,
        ]);
    }

    public function test_can_delete_comment(): void
    {
        $comment = TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'To be deleted',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->deleteJson("/api/v1/comments/{$comment->id}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseMissing('ticket_comments', ['id' => $comment->id]);
    }

    public function test_can_get_ticket_comments(): void
    {
        TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'First comment',
        ]);

        TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'client_id' => $this->client->id,
            'content' => 'Client reply',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->getJson("/api/v1/tickets/{$this->ticket->id}/comments");

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(2, 'data');
    }

    public function test_ticket_comments_ordered_by_created_at_asc(): void
    {
        $firstComment = TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'First',
            'created_at' => now()->subMinutes(5),
        ]);

        $secondComment = TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'Second',
            'created_at' => now(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->getJson("/api/v1/tickets/{$this->ticket->id}/comments");

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertEquals('First', $data[0]['content']);
        $this->assertEquals('Second', $data[1]['content']);
    }

    public function test_can_mark_comment_as_read(): void
    {
        $comment = TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'user_id' => $this->user->id,
            'content' => 'Test comment',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->userToken}")
            ->postJson("/api/v1/comments/{$comment->id}/read", [
                'client_id' => $this->client->id,
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_unauthenticated_cannot_access_comments(): void
    {
        $response = $this->getJson('/api/v1/comments');

        $response->assertStatus(401);
    }
}
