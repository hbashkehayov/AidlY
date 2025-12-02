<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;

class AnalyticsTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $agent;
    protected string $adminToken;
    protected string $agentToken;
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

        $this->adminToken = app(\App\Services\JwtService::class)->generateToken($this->admin);
        $this->agentToken = app(\App\Services\JwtService::class)->generateToken($this->agent);

        $this->client = Client::factory()->create();
    }

    public function test_can_get_dashboard_stats(): void
    {
        // Create some test data
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
        ]);

        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'status' => 'resolved',
            'resolved_at' => now(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/dashboard/stats');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'tickets' => ['total', 'open', 'resolved', 'closed', 'new_in_period'],
                    'clients' => ['total', 'active', 'new_in_period'],
                    'agents' => ['total', 'with_open_tickets'],
                    'response_times' => ['avg_first_response_hours', 'avg_resolution_hours'],
                ],
            ]);
    }

    public function test_can_get_ticket_trends(): void
    {
        // Create tickets over the past week
        for ($i = 0; $i < 7; $i++) {
            Ticket::factory()->create([
                'client_id' => $this->client->id,
                'created_at' => Carbon::now()->subDays($i),
            ]);
        }

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/dashboard/trends?days=7');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
            ]);

        // Should return 7 days of data
        $this->assertCount(7, $response->json('data'));

        // Each day should have the expected structure
        $firstDay = $response->json('data.0');
        $this->assertArrayHasKey('date', $firstDay);
        $this->assertArrayHasKey('tickets', $firstDay);
        $this->assertArrayHasKey('resolved', $firstDay);
        $this->assertArrayHasKey('open', $firstDay);
    }

    public function test_can_get_agent_performance(): void
    {
        // Assign tickets to agent
        Ticket::factory()->count(10)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
        ]);

        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'status' => 'resolved',
            'resolved_at' => now(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/dashboard/agent-performance');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
            ]);

        // Check agent data is present
        $agentData = collect($response->json('data'))->firstWhere('agent_id', $this->agent->id);
        $this->assertNotNull($agentData);
        $this->assertArrayHasKey('tickets_assigned', $agentData);
        $this->assertArrayHasKey('tickets_resolved', $agentData);
        $this->assertArrayHasKey('resolution_rate', $agentData);
    }

    public function test_can_get_agent_queue(): void
    {
        // Create tickets assigned to agent
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'status' => 'open',
            'priority' => 'urgent',
        ]);

        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'status' => 'pending',
            'priority' => 'low',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->getJson('/api/v1/dashboard/agent-queue');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
            ]);

        // Agent should see 8 tickets (5 open + 3 pending)
        $this->assertCount(8, $response->json('data'));
    }

    public function test_agent_queue_is_sorted_by_priority(): void
    {
        // Create tickets with different priorities
        Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'status' => 'open',
            'priority' => 'low',
            'created_at' => Carbon::now()->subHour(),
        ]);

        Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
            'status' => 'open',
            'priority' => 'urgent',
            'created_at' => Carbon::now(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->getJson('/api/v1/dashboard/agent-queue');

        $response->assertStatus(200);

        $data = $response->json('data');
        // Urgent should come first
        $this->assertEquals('urgent', $data[0]['priority']);
        $this->assertEquals('low', $data[1]['priority']);
    }

    public function test_can_get_sla_compliance(): void
    {
        // Create tickets resolved within SLA (24 hours)
        Ticket::factory()->count(8)->create([
            'client_id' => $this->client->id,
            'status' => 'resolved',
            'created_at' => Carbon::now()->subHours(12),
            'resolved_at' => Carbon::now(),
        ]);

        // Create tickets resolved outside SLA
        Ticket::factory()->count(2)->create([
            'client_id' => $this->client->id,
            'status' => 'resolved',
            'created_at' => Carbon::now()->subHours(48),
            'resolved_at' => Carbon::now(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/dashboard/sla-compliance');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'total_resolved',
                    'within_sla',
                    'compliance_rate',
                ],
            ]);

        $data = $response->json('data');
        $this->assertEquals(10, $data['total_resolved']);
        $this->assertEquals(8, $data['within_sla']);
        $this->assertEquals(80.0, $data['compliance_rate']);
    }

    public function test_stats_filter_by_period(): void
    {
        // Create old tickets (more than a week ago)
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'created_at' => Carbon::now()->subDays(10),
        ]);

        // Create recent tickets (within the past week)
        Ticket::factory()->count(3)->create([
            'client_id' => $this->client->id,
            'created_at' => Carbon::now()->subDays(2),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/dashboard/stats?period=week');

        $response->assertStatus(200);

        $data = $response->json('data');
        // new_in_period should only count tickets from the past week (3)
        $this->assertEquals(3, $data['tickets']['new_in_period']);
    }

    public function test_unauthenticated_cannot_access_analytics(): void
    {
        $response = $this->getJson('/api/v1/dashboard/stats');

        $response->assertStatus(401);
    }

    public function test_agent_can_access_their_own_queue(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->getJson('/api/v1/dashboard/agent-queue');

        $response->assertStatus(200);
    }

    public function test_stats_returns_correct_agent_count(): void
    {
        // Create additional active agents
        User::factory()->count(3)->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        User::factory()->count(2)->create([
            'role' => 'agent',
            'is_active' => false, // Inactive agents
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/dashboard/stats');

        $response->assertStatus(200);

        // Should count admin (1) + agent (1) + 3 active agents = 5
        $this->assertEquals(5, $response->json('data.agents.total'));
    }
}
