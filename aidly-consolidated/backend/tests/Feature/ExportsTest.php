<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;

class ExportsTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected string $token;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();

        $this->admin = User::factory()->create([
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->token = app(\App\Services\JwtService::class)->generateToken($this->admin);
    }

    public function test_can_export_reports(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/reports', [
                'format' => 'csv',
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure(['export_id']);
    }

    public function test_can_export_reports_as_excel(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/reports', [
                'format' => 'excel',
            ]);

        $response->assertStatus(200);
    }

    public function test_can_export_tickets(): void
    {
        $client = Client::factory()->create();
        Ticket::factory()->count(5)->create([
            'client_id' => $client->id,
            'status' => 'open',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/tickets');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'export_id',
                'data',
            ]);

        $this->assertCount(5, $response->json('data'));
    }

    public function test_can_export_tickets_with_status_filter(): void
    {
        $client = Client::factory()->create();
        Ticket::factory()->count(3)->create([
            'client_id' => $client->id,
            'status' => 'open',
        ]);
        Ticket::factory()->count(2)->create([
            'client_id' => $client->id,
            'status' => 'closed',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/tickets', [
                'status' => 'open',
            ]);

        $response->assertStatus(200);
        $this->assertCount(3, $response->json('data'));
    }

    public function test_can_export_tickets_with_priority_filter(): void
    {
        $client = Client::factory()->create();
        Ticket::factory()->count(2)->create([
            'client_id' => $client->id,
            'priority' => 'high',
        ]);
        Ticket::factory()->count(4)->create([
            'client_id' => $client->id,
            'priority' => 'low',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/tickets', [
                'priority' => 'high',
            ]);

        $response->assertStatus(200);
        $this->assertCount(2, $response->json('data'));
    }

    public function test_can_export_agents(): void
    {
        User::factory()->count(3)->create(['role' => 'agent']);
        User::factory()->count(2)->create(['role' => 'supervisor']);
        User::factory()->create(['role' => 'admin']); // Should not be included

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/agents');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'export_id',
                'data',
            ]);

        // Should have 5 (3 agents + 2 supervisors)
        $this->assertCount(5, $response->json('data'));
    }

    public function test_can_create_custom_export(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/custom', [
                'query' => 'SELECT * FROM tickets',
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure(['export_id']);
    }

    public function test_can_get_export_status(): void
    {
        // Create an export first
        $exportResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/tickets');

        $exportId = $exportResponse->json('export_id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/exports/{$exportId}/status");

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => ['id', 'type', 'status', 'created_at'],
            ]);
    }

    public function test_export_status_returns_404_for_nonexistent(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/exports/nonexistent-id/status');

        $response->assertStatus(404)
            ->assertJson(['success' => false, 'message' => 'Export not found']);
    }

    public function test_can_download_export(): void
    {
        $client = Client::factory()->create();
        Ticket::factory()->create(['client_id' => $client->id]);

        // Create an export
        $exportResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/exports/tickets');

        $exportId = $exportResponse->json('export_id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->get("/api/v1/exports/{$exportId}/download");

        $response->assertStatus(200);
        $response->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
    }

    public function test_download_returns_404_for_nonexistent_export(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/exports/nonexistent-id/download');

        $response->assertStatus(404);
    }

    public function test_unauthenticated_cannot_access_exports(): void
    {
        $response = $this->postJson('/api/v1/exports/tickets');

        $response->assertStatus(401);
    }
}
