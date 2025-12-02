<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use Illuminate\Foundation\Testing\RefreshDatabase;

class ClientTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $agent;
    protected string $adminToken;
    protected string $agentToken;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create([
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->agent = User::factory()->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        $this->adminToken = app(\App\Services\JwtService::class)->generateToken($this->admin);
        $this->agentToken = app(\App\Services\JwtService::class)->generateToken($this->agent);
    }

    public function test_can_list_clients(): void
    {
        Client::factory()->count(5)->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/clients');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
                'meta' => ['current_page', 'per_page', 'total', 'last_page'],
            ]);

        $this->assertCount(5, $response->json('data'));
    }

    public function test_can_create_client(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/clients', [
                'name' => 'New Client',
                'email' => 'newclient@example.com',
                'phone' => '+1234567890',
                'company' => 'Test Company',
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'New Client',
                    'email' => 'newclient@example.com',
                    'company' => 'Test Company',
                ],
            ]);

        $this->assertDatabaseHas('clients', [
            'email' => 'newclient@example.com',
        ]);
    }

    public function test_cannot_create_client_with_duplicate_email(): void
    {
        Client::factory()->create(['email' => 'existing@example.com']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/clients', [
                'name' => 'Another Client',
                'email' => 'existing@example.com',
            ]);

        $response->assertStatus(422);
    }

    public function test_can_view_single_client(): void
    {
        $client = Client::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson("/api/v1/clients/{$client->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $client->id,
                    'email' => $client->email,
                ],
            ]);
    }

    public function test_can_update_client(): void
    {
        $client = Client::factory()->create([
            'name' => 'Original Name',
            'company' => 'Original Company',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->putJson("/api/v1/clients/{$client->id}", [
                'name' => 'Updated Name',
                'company' => 'Updated Company',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Updated Name',
                    'company' => 'Updated Company',
                ],
            ]);
    }

    public function test_can_delete_client(): void
    {
        $client = Client::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->deleteJson("/api/v1/clients/{$client->id}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertSoftDeleted('clients', ['id' => $client->id]);
    }

    public function test_can_get_client_tickets(): void
    {
        $client = Client::factory()->create();
        Ticket::factory()->count(3)->create(['client_id' => $client->id]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson("/api/v1/clients/{$client->id}/tickets");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
            ]);

        $this->assertCount(3, $response->json('data'));
    }

    public function test_can_search_clients_by_name(): void
    {
        Client::factory()->create(['name' => 'John Smith']);
        Client::factory()->create(['name' => 'Jane Doe']);
        Client::factory()->create(['name' => 'Bob Johnson']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/clients?search=John');

        $response->assertStatus(200);
        $this->assertCount(2, $response->json('data')); // John Smith and Bob Johnson
    }

    public function test_can_filter_vip_clients(): void
    {
        Client::factory()->count(3)->create(['is_vip' => true]);
        Client::factory()->count(5)->create(['is_vip' => false]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/clients?is_vip=1');

        $response->assertStatus(200);
        $this->assertCount(3, $response->json('data'));
    }

    public function test_can_mark_client_as_vip(): void
    {
        $client = Client::factory()->create(['is_vip' => false]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->putJson("/api/v1/clients/{$client->id}", [
                'is_vip' => true,
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('clients', [
            'id' => $client->id,
            'is_vip' => true,
        ]);
    }

    public function test_admin_can_merge_clients(): void
    {
        $primaryClient = Client::factory()->create();
        $secondaryClient = Client::factory()->create();

        // Create tickets for secondary client
        Ticket::factory()->count(2)->create(['client_id' => $secondaryClient->id]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/clients/merge', [
                'primary_id' => $primaryClient->id,
                'merge_id' => $secondaryClient->id,
            ]);

        $response->assertStatus(200);

        // Tickets should be transferred to primary client
        $this->assertEquals(2, Ticket::where('client_id', $primaryClient->id)->count());
    }

    public function test_agent_cannot_merge_clients(): void
    {
        $primaryClient = Client::factory()->create();
        $secondaryClient = Client::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->postJson('/api/v1/clients/merge', [
                'primary_client_id' => $primaryClient->id,
                'secondary_client_id' => $secondaryClient->id,
            ]);

        $response->assertStatus(403);
    }

    public function test_validation_fails_without_required_fields(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/clients', []);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'email']);
    }

    public function test_validation_fails_with_invalid_email(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/clients', [
                'name' => 'Test Client',
                'email' => 'not-an-email',
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['email']);
    }
}
