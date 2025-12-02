<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use App\Models\Attachment;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;

class AttachmentTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected string $token;
    protected Client $client;
    protected Ticket $ticket;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');

        $this->user = User::factory()->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        $this->token = app(\App\Services\JwtService::class)->generateToken($this->user);

        $this->client = Client::factory()->create();

        $this->ticket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->user->id,
        ]);
    }

    public function test_can_list_ticket_attachments(): void
    {
        // Create attachments for the ticket
        Attachment::create([
            'ticket_id' => $this->ticket->id,
            'file_name' => 'document.pdf',
            'mime_type' => 'application/pdf',
            'file_size' => 1024,
            'storage_path' => 'attachments/test/document.pdf',
        ]);

        Attachment::create([
            'ticket_id' => $this->ticket->id,
            'file_name' => 'image.png',
            'mime_type' => 'image/png',
            'file_size' => 2048,
            'storage_path' => 'attachments/test/image.png',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/tickets/{$this->ticket->id}/attachments");

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(2, 'data');
    }

    public function test_can_download_attachment(): void
    {
        $fileContent = 'Test file content';
        Storage::disk('local')->put('attachments/test/document.txt', $fileContent);

        $attachment = Attachment::create([
            'ticket_id' => $this->ticket->id,
            'file_name' => 'document.txt',
            'mime_type' => 'text/plain',
            'file_size' => strlen($fileContent),
            'storage_path' => 'attachments/test/document.txt',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->get("/api/v1/attachments/{$attachment->id}/download");

        $response->assertStatus(200);
        $response->assertHeader('Content-Type', 'text/plain; charset=UTF-8');
    }

    public function test_download_returns_404_for_missing_file(): void
    {
        $attachment = Attachment::create([
            'ticket_id' => $this->ticket->id,
            'file_name' => 'missing.pdf',
            'mime_type' => 'application/pdf',
            'file_size' => 1024,
            'storage_path' => 'attachments/test/nonexistent.pdf',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/attachments/{$attachment->id}/download");

        $response->assertStatus(404)
            ->assertJson(['success' => false, 'message' => 'File not found']);
    }

    public function test_cannot_access_attachments_without_auth(): void
    {
        $response = $this->getJson("/api/v1/tickets/{$this->ticket->id}/attachments");

        $response->assertStatus(401);
    }

    // Public access tests
    public function test_public_can_list_attachments_with_valid_token(): void
    {
        Attachment::create([
            'ticket_id' => $this->ticket->id,
            'file_name' => 'public-doc.pdf',
            'mime_type' => 'application/pdf',
            'file_size' => 1024,
            'storage_path' => 'attachments/test/public-doc.pdf',
        ]);

        $response = $this->getJson("/api/v1/public/tickets/{$this->ticket->id}/attachments?token={$this->ticket->public_token}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_public_cannot_list_attachments_without_token(): void
    {
        $response = $this->getJson("/api/v1/public/tickets/{$this->ticket->id}/attachments");

        $response->assertStatus(401)
            ->assertJson(['success' => false, 'message' => 'Token required']);
    }

    public function test_public_cannot_list_attachments_with_invalid_token(): void
    {
        $response = $this->getJson("/api/v1/public/tickets/{$this->ticket->id}/attachments?token=invalid-token");

        $response->assertStatus(403)
            ->assertJson(['success' => false, 'message' => 'Invalid token']);
    }

    public function test_public_can_download_with_valid_token(): void
    {
        $fileContent = 'Public file content';
        Storage::disk('local')->put('attachments/test/public.txt', $fileContent);

        $attachment = Attachment::create([
            'ticket_id' => $this->ticket->id,
            'file_name' => 'public.txt',
            'mime_type' => 'text/plain',
            'file_size' => strlen($fileContent),
            'storage_path' => 'attachments/test/public.txt',
        ]);

        $response = $this->get("/api/v1/public/attachments/{$attachment->id}/download?token={$this->ticket->public_token}");

        $response->assertStatus(200);
    }

    public function test_public_download_requires_token(): void
    {
        $attachment = Attachment::create([
            'ticket_id' => $this->ticket->id,
            'file_name' => 'document.pdf',
            'mime_type' => 'application/pdf',
            'file_size' => 1024,
            'storage_path' => 'attachments/test/document.pdf',
        ]);

        $response = $this->getJson("/api/v1/public/attachments/{$attachment->id}/download");

        $response->assertStatus(401);
    }

    public function test_public_download_fails_with_wrong_ticket_token(): void
    {
        // Create another ticket with different token
        $otherTicket = Ticket::factory()->create([
            'client_id' => $this->client->id,
        ]);

        $attachment = Attachment::create([
            'ticket_id' => $this->ticket->id,
            'file_name' => 'document.pdf',
            'mime_type' => 'application/pdf',
            'file_size' => 1024,
            'storage_path' => 'attachments/test/document.pdf',
        ]);

        // Try to download with wrong ticket's token
        $response = $this->getJson("/api/v1/public/attachments/{$attachment->id}/download?token={$otherTicket->public_token}");

        $response->assertStatus(403);
    }
}
