<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use App\Models\TicketComment;
use Illuminate\Foundation\Testing\RefreshDatabase;

class MetricsTest extends TestCase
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

    // =====================
    // Ticket Metrics Tests
    // =====================

    public function test_can_get_ticket_metrics(): void
    {
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/metrics/ticket-metrics');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    'total_created',
                    'total_resolved',
                    'total_closed',
                    'avg_resolution_time',
                    'first_response_time',
                    'by_priority',
                    'by_source',
                    'daily_volume',
                    'period',
                ],
            ]);
    }

    public function test_ticket_metrics_counts_by_priority(): void
    {
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'priority' => 'high',
            'created_at' => now(),
        ]);

        Ticket::factory()->count(2)->create([
            'client_id' => $this->client->id,
            'priority' => 'low',
            'created_at' => now(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/metrics/ticket-metrics?start_date=' . now()->subDay()->toDateString() . '&end_date=' . now()->addDay()->toDateString());

        $data = $response->json('data.by_priority');
        $this->assertGreaterThanOrEqual(3, $data['high']);
        $this->assertGreaterThanOrEqual(2, $data['low']);
    }

    public function test_ticket_metrics_filters_by_date_range(): void
    {
        // Old tickets
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'created_at' => now()->subDays(60),
        ]);

        // Recent tickets
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'created_at' => now()->subDays(5),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/metrics/ticket-metrics?start_date=' . now()->subDays(30)->toDateString());

        $this->assertEquals(5, $response->json('data.total_created'));
    }

    // =====================
    // Agent Metrics Tests
    // =====================

    public function test_can_get_agent_metrics(): void
    {
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/metrics/agent-metrics');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $agents = $response->json('data');
        $this->assertGreaterThan(0, count($agents));
    }

    public function test_agent_metrics_include_workload(): void
    {
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'status' => 'open',
        ]);

        Ticket::factory()->count(2)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'status' => 'resolved',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/metrics/agent-metrics');

        $agentMetrics = collect($response->json('data'))->firstWhere('agent_id', $this->agent->id);
        $this->assertEquals(3, $agentMetrics['current_workload']);
    }

    public function test_agent_metrics_counts_comments(): void
    {
        $ticket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'created_at' => now(),
        ]);

        TicketComment::create([
            'ticket_id' => $ticket->id,
            'user_id' => $this->agent->id,
            'content' => 'Agent comment 1',
            'created_at' => now(),
        ]);

        TicketComment::create([
            'ticket_id' => $ticket->id,
            'user_id' => $this->agent->id,
            'content' => 'Agent comment 2',
            'created_at' => now(),
        ]);

        // Use a date range that includes today
        $startDate = now()->subDays(30)->toDateString();
        $endDate = now()->addDay()->toDateString();

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/metrics/agent-metrics?start_date={$startDate}&end_date={$endDate}");

        $agentMetrics = collect($response->json('data'))->firstWhere('agent_id', $this->agent->id);
        $this->assertNotNull($agentMetrics, 'Agent metrics should exist');
        $this->assertGreaterThanOrEqual(2, $agentMetrics['comments_made']);
    }

    // =====================
    // Client Metrics Tests
    // =====================

    public function test_can_get_client_metrics(): void
    {
        Client::factory()->count(5)->create();
        Client::factory()->create(['is_vip' => true]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/metrics/client-metrics');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    'total_clients',
                    'new_clients',
                    'vip_clients',
                    'clients_with_tickets',
                    'top_clients',
                    'avg_tickets_per_client',
                    'period',
                ],
            ]);
    }

    public function test_client_metrics_counts_vip_clients(): void
    {
        Client::factory()->count(3)->create(['is_vip' => false]);
        Client::factory()->count(2)->create(['is_vip' => true]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/metrics/client-metrics');

        // +1 for the default client in setUp
        $this->assertEquals(2, $response->json('data.vip_clients'));
    }

    public function test_client_metrics_includes_top_clients(): void
    {
        $topClient = Client::factory()->create(['name' => 'Top Client']);
        Ticket::factory()->count(10)->create([
            'client_id' => $topClient->id,
            'created_at' => now(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/metrics/client-metrics?start_date=' . now()->subDays(1)->toDateString());

        $topClients = $response->json('data.top_clients');
        // Assert that top_clients contains data
        $this->assertNotEmpty($topClients);
        // Assert structure
        $this->assertArrayHasKey('name', $topClients[0]);
        $this->assertArrayHasKey('tickets_count', $topClients[0]);
    }

    public function test_unauthenticated_cannot_access_metrics(): void
    {
        $response = $this->getJson('/api/v1/metrics/ticket-metrics');

        $response->assertStatus(401);
    }
}
