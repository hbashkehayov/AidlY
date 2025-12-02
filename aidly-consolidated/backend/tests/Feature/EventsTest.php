<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;

class EventsTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected string $token;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();

        $this->user = User::factory()->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        $this->token = app(\App\Services\JwtService::class)->generateToken($this->user);
    }

    public function test_can_track_event(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/events', [
                'type' => 'page_view',
                'name' => 'Dashboard',
                'data' => ['page' => '/dashboard'],
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true, 'message' => 'Event tracked']);
    }

    public function test_tracked_event_includes_user_info(): void
    {
        $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/events', [
                'type' => 'ticket_created',
                'name' => 'New Ticket',
            ]);

        $events = Cache::get('tracked_events', []);
        $this->assertCount(1, $events);
        $this->assertEquals($this->user->id, $events[0]['user_id']);
        $this->assertEquals('ticket_created', $events[0]['type']);
    }

    public function test_can_track_event_with_custom_data(): void
    {
        $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/events', [
                'type' => 'search',
                'name' => 'Ticket Search',
                'data' => [
                    'query' => 'urgent tickets',
                    'results_count' => 15,
                ],
            ]);

        $events = Cache::get('tracked_events', []);
        $this->assertEquals('urgent tickets', $events[0]['data']['query']);
        $this->assertEquals(15, $events[0]['data']['results_count']);
    }

    public function test_can_track_batch_events(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/events/batch', [
                'events' => [
                    ['type' => 'page_view', 'name' => 'Page 1'],
                    ['type' => 'page_view', 'name' => 'Page 2'],
                    ['type' => 'ticket_created', 'name' => 'New Ticket'],
                ],
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true, 'message' => '3 events tracked']);

        $events = Cache::get('tracked_events', []);
        $this->assertCount(3, $events);
    }

    public function test_can_get_event_types(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/events/types');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    '*' => ['id', 'name', 'description'],
                ],
            ]);

        $types = collect($response->json('data'))->pluck('id')->toArray();
        $this->assertContains('page_view', $types);
        $this->assertContains('ticket_created', $types);
        $this->assertContains('custom', $types);
    }

    public function test_can_get_event_statistics(): void
    {
        // Track some events first
        Cache::put('tracked_events', [
            ['type' => 'page_view', 'timestamp' => now()->toIso8601String()],
            ['type' => 'page_view', 'timestamp' => now()->toIso8601String()],
            ['type' => 'ticket_created', 'timestamp' => now()->toIso8601String()],
        ], now()->addDay());

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/events/statistics');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    'total_events',
                    'by_type',
                    'by_hour',
                    'period',
                ],
            ]);

        $this->assertEquals(3, $response->json('data.total_events'));
        $this->assertEquals(2, $response->json('data.by_type.page_view'));
        $this->assertEquals(1, $response->json('data.by_type.ticket_created'));
    }

    public function test_statistics_handles_empty_events(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/events/statistics');

        $response->assertStatus(200);
        $this->assertEquals(0, $response->json('data.total_events'));
    }

    public function test_unauthenticated_cannot_track_events(): void
    {
        $response = $this->postJson('/api/v1/events', [
            'type' => 'page_view',
        ]);

        $response->assertStatus(401);
    }
}
