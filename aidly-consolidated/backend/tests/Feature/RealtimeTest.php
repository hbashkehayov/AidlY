<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use Illuminate\Foundation\Testing\RefreshDatabase;

class RealtimeTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $agent;
    protected string $token;
    protected Client $client;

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

        $this->token = app(\App\Services\JwtService::class)->generateToken($this->admin);

        $this->client = Client::factory()->create();
    }

    public function test_can_get_current_stats(): void
    {
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/current-stats');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    'active_tickets',
                    'tickets_today',
                    'resolved_today',
                    'unassigned',
                    'active_agents',
                    'avg_response_time',
                    'queue_size',
                    'timestamp',
                ],
            ]);
    }

    public function test_current_stats_counts_active_tickets(): void
    {
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
        ]);

        Ticket::factory()->count(2)->create([
            'client_id' => $this->client->id,
            'status' => 'pending',
        ]);

        Ticket::factory()->count(4)->create([
            'client_id' => $this->client->id,
            'status' => 'closed',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/current-stats');

        $this->assertEquals(5, $response->json('data.active_tickets'));
    }

    public function test_current_stats_counts_unassigned(): void
    {
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => null,
        ]);

        Ticket::factory()->count(2)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/current-stats');

        $this->assertEquals(3, $response->json('data.unassigned'));
    }

    public function test_current_stats_counts_tickets_today(): void
    {
        // Tickets created today
        Ticket::factory()->count(4)->create([
            'client_id' => $this->client->id,
            'created_at' => now(),
        ]);

        // Tickets from yesterday
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'created_at' => now()->subDay(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/current-stats');

        $this->assertEquals(4, $response->json('data.tickets_today'));
    }

    public function test_can_get_active_agents(): void
    {
        User::factory()->count(3)->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/active-agents');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Should include the 3 new agents + original agent from setUp
        $this->assertCount(4, $response->json('data'));
    }

    public function test_active_agents_includes_workload(): void
    {
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'status' => 'open',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/active-agents');

        $agentData = collect($response->json('data'))->firstWhere('id', $this->agent->id);
        $this->assertEquals(5, $agentData['assigned_tickets']);
    }

    public function test_active_agents_excludes_inactive(): void
    {
        User::factory()->create([
            'role' => 'agent',
            'is_active' => false,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/active-agents');

        // Should only have 1 agent (the active one from setUp)
        $this->assertCount(1, $response->json('data'));
    }

    public function test_can_get_queue_status(): void
    {
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/queue-status');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    'total_in_queue',
                    'by_priority',
                    'oldest_ticket',
                    'avg_wait_time',
                    'agents_available',
                    'timestamp',
                ],
            ]);
    }

    public function test_queue_status_breaks_down_by_priority(): void
    {
        Ticket::factory()->count(2)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
            'priority' => 'urgent',
        ]);

        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
            'priority' => 'high',
        ]);

        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
            'priority' => 'medium',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/queue-status');

        $byPriority = $response->json('data.by_priority');
        $this->assertEquals(2, $byPriority['urgent']);
        $this->assertEquals(3, $byPriority['high']);
        $this->assertEquals(5, $byPriority['medium']);
    }

    public function test_queue_status_counts_available_agents(): void
    {
        User::factory()->count(5)->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        User::factory()->count(2)->create([
            'role' => 'agent',
            'is_active' => false,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/realtime/queue-status');

        // 5 new active + 1 from setUp
        $this->assertEquals(6, $response->json('data.agents_available'));
    }

    public function test_unauthenticated_cannot_access_realtime(): void
    {
        $response = $this->getJson('/api/v1/realtime/current-stats');

        $response->assertStatus(401);
    }
}
