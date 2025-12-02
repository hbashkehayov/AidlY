<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use App\Models\Category;
use Illuminate\Foundation\Testing\RefreshDatabase;

class TicketTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected string $token;
    protected Client $client;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->token = app(\App\Services\JwtService::class)->generateToken($this->user);

        $this->client = Client::create([
            'name' => 'Test Client',
            'email' => 'client@example.com',
        ]);
    }

    public function test_can_list_tickets(): void
    {
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/tickets');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
                'meta' => ['current_page', 'per_page', 'total', 'last_page'],
            ]);
    }

    public function test_can_create_ticket(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/tickets', [
                'subject' => 'Test Ticket',
                'description' => 'This is a test ticket description',
                'client_id' => $this->client->id,
                'priority' => 'medium',
                'source' => 'web_form',
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'subject' => 'Test Ticket',
                    'priority' => 'medium',
                    'status' => 'open',
                ],
            ]);

        $this->assertDatabaseHas('tickets', [
            'subject' => 'Test Ticket',
            'client_id' => $this->client->id,
        ]);
    }

    public function test_can_view_single_ticket(): void
    {
        $ticket = Ticket::factory()->create([
            'client_id' => $this->client->id,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/tickets/{$ticket->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $ticket->id,
                    'subject' => $ticket->subject,
                ],
            ]);
    }

    public function test_can_update_ticket(): void
    {
        $ticket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'status' => 'open',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->putJson("/api/v1/tickets/{$ticket->id}", [
                'status' => 'pending',
                'priority' => 'high',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'status' => 'pending',
                    'priority' => 'high',
                ],
            ]);
    }

    public function test_can_assign_ticket(): void
    {
        $ticket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => null,
        ]);

        $agent = User::factory()->create(['role' => 'agent', 'is_active' => true]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->putJson("/api/v1/tickets/{$ticket->id}", [
                'assigned_agent_id' => $agent->id,
            ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('tickets', [
            'id' => $ticket->id,
            'assigned_agent_id' => $agent->id,
        ]);
    }

    public function test_can_add_comment_to_ticket(): void
    {
        $ticket = Ticket::factory()->open()->create([
            'client_id' => $this->client->id,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/tickets/{$ticket->id}/comments", [
                'content' => 'This is a test comment',
                'is_internal_note' => false,
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'content' => 'This is a test comment',
                ],
            ]);
    }

    public function test_can_archive_ticket(): void
    {
        $ticket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'is_archived' => false,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->deleteJson("/api/v1/tickets/{$ticket->id}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('tickets', [
            'id' => $ticket->id,
            'is_archived' => true,
        ]);
    }

    public function test_can_get_ticket_stats(): void
    {
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
        ]);

        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'status' => 'resolved',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/tickets/stats');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'total',
                    'open',
                    'by_priority',
                    'by_status',
                ],
            ]);
    }

    public function test_non_admin_can_only_see_assigned_tickets(): void
    {
        $agent = User::factory()->create(['role' => 'agent', 'is_active' => true]);
        $agentToken = app(\App\Services\JwtService::class)->generateToken($agent);

        // Create tickets assigned to agent
        Ticket::factory()->count(2)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $agent->id,
        ]);

        // Create unassigned tickets (should be visible)
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => null,
        ]);

        // Create tickets assigned to other agent (should not be visible)
        $otherAgent = User::factory()->create(['role' => 'agent']);
        Ticket::factory()->count(2)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $otherAgent->id,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$agentToken}")
            ->getJson('/api/v1/tickets');

        $response->assertStatus(200);

        // Agent should see their tickets (2) + unassigned (3) = 5
        $this->assertCount(5, $response->json('data'));
    }
}
