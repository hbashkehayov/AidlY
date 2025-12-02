<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use Illuminate\Foundation\Testing\RefreshDatabase;

class ClientNoteTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected string $token;
    protected Client $client;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        $this->token = app(\App\Services\JwtService::class)->generateToken($this->user);

        $this->client = Client::factory()->create([
            'notes' => null,
        ]);
    }

    public function test_can_list_client_notes(): void
    {
        $this->client->update([
            'notes' => [
                [
                    'id' => 'note-1',
                    'note' => 'First note',
                    'created_by' => $this->user->id,
                    'created_by_name' => $this->user->name,
                    'created_at' => now()->subDay()->toIso8601String(),
                    'is_pinned' => false,
                ],
                [
                    'id' => 'note-2',
                    'note' => 'Second note',
                    'created_by' => $this->user->id,
                    'created_by_name' => $this->user->name,
                    'created_at' => now()->toIso8601String(),
                    'is_pinned' => true,
                ],
            ],
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/clients/{$this->client->id}/notes");

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(2, 'data');

        // Pinned note should be first
        $data = $response->json('data');
        $this->assertTrue($data[0]['is_pinned']);
    }

    public function test_can_create_client_note(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/clients/{$this->client->id}/notes", [
                'note' => 'This is a new note about the client',
            ]);

        $response->assertStatus(201)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => ['id', 'note', 'created_by', 'created_at', 'is_pinned'],
            ]);

        $this->client->refresh();
        $this->assertCount(1, $this->client->notes);
    }

    public function test_create_note_requires_content(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/clients/{$this->client->id}/notes", []);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['note']);
    }

    public function test_create_note_validates_max_length(): void
    {
        $longNote = str_repeat('a', 5001);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/clients/{$this->client->id}/notes", [
                'note' => $longNote,
            ]);

        $response->assertStatus(422);
    }

    public function test_can_update_client_note(): void
    {
        $noteId = 'note-123';
        $this->client->update([
            'notes' => [
                [
                    'id' => $noteId,
                    'note' => 'Original content',
                    'created_by' => $this->user->id,
                    'created_at' => now()->toIso8601String(),
                    'is_pinned' => false,
                ],
            ],
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->putJson("/api/v1/clients/{$this->client->id}/notes/{$noteId}", [
                'note' => 'Updated content',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'note' => 'Updated content',
                ],
            ]);

        $this->client->refresh();
        $this->assertEquals('Updated content', $this->client->notes[0]['note']);
    }

    public function test_update_nonexistent_note_returns_404(): void
    {
        $this->client->update(['notes' => []]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->putJson("/api/v1/clients/{$this->client->id}/notes/nonexistent", [
                'note' => 'Updated content',
            ]);

        $response->assertStatus(404)
            ->assertJson(['success' => false, 'message' => 'Note not found']);
    }

    public function test_can_delete_client_note(): void
    {
        $noteId = 'note-to-delete';
        $this->client->update([
            'notes' => [
                [
                    'id' => $noteId,
                    'note' => 'Will be deleted',
                    'created_at' => now()->toIso8601String(),
                ],
                [
                    'id' => 'note-keep',
                    'note' => 'Will be kept',
                    'created_at' => now()->toIso8601String(),
                ],
            ],
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->deleteJson("/api/v1/clients/{$this->client->id}/notes/{$noteId}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->client->refresh();
        $this->assertCount(1, $this->client->notes);
        $this->assertEquals('note-keep', $this->client->notes[0]['id']);
    }

    public function test_can_pin_note(): void
    {
        $noteId = 'note-to-pin';
        $this->client->update([
            'notes' => [
                [
                    'id' => $noteId,
                    'note' => 'Important note',
                    'created_at' => now()->toIso8601String(),
                    'is_pinned' => false,
                ],
            ],
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/clients/{$this->client->id}/notes/{$noteId}/pin");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => ['is_pinned' => true],
            ]);
    }

    public function test_can_unpin_note(): void
    {
        $noteId = 'pinned-note';
        $this->client->update([
            'notes' => [
                [
                    'id' => $noteId,
                    'note' => 'Pinned note',
                    'created_at' => now()->toIso8601String(),
                    'is_pinned' => true,
                ],
            ],
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/clients/{$this->client->id}/notes/{$noteId}/pin");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => ['is_pinned' => false],
            ]);
    }

    public function test_pin_nonexistent_note_returns_404(): void
    {
        $this->client->update(['notes' => []]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/clients/{$this->client->id}/notes/nonexistent/pin");

        $response->assertStatus(404);
    }

    public function test_notes_for_nonexistent_client_returns_404(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/clients/00000000-0000-0000-0000-000000000000/notes');

        $response->assertStatus(404);
    }

    public function test_unauthenticated_cannot_access_notes(): void
    {
        $response = $this->getJson("/api/v1/clients/{$this->client->id}/notes");

        $response->assertStatus(401);
    }
}
