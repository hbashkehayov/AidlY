<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use App\Models\Notification;
use Illuminate\Foundation\Testing\RefreshDatabase;

class NotificationTest extends TestCase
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

        $this->client = Client::factory()->create();
    }

    protected function createNotification(array $attributes = []): Notification
    {
        return Notification::create(array_merge([
            'type' => 'ticket_created',
            'notifiable_type' => User::class,
            'notifiable_id' => $this->user->id,
            'title' => 'Test Notification',
            'message' => 'This is a test notification',
            'is_read' => false,
        ], $attributes));
    }

    public function test_can_list_notifications(): void
    {
        // Create some notifications
        $this->createNotification();
        $this->createNotification(['title' => 'Second notification']);
        $this->createNotification(['title' => 'Third notification']);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/notifications');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
                'meta' => ['current_page', 'per_page', 'total', 'last_page'],
            ]);

        $this->assertCount(3, $response->json('data'));
    }

    public function test_can_filter_unread_notifications(): void
    {
        $this->createNotification(['is_read' => false]);
        $this->createNotification(['is_read' => false]);
        $this->createNotification(['is_read' => true]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/notifications?unread_only=1');

        $response->assertStatus(200);
        $this->assertCount(2, $response->json('data'));
    }

    public function test_can_get_notification_stats(): void
    {
        $this->createNotification(['is_read' => false]);
        $this->createNotification(['is_read' => false]);
        $this->createNotification(['is_read' => true]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/notifications/stats');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'total' => 3,
                    'unread' => 2,
                ],
            ]);
    }

    public function test_can_mark_notification_as_read(): void
    {
        $notification = $this->createNotification(['is_read' => false]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/notifications/{$notification->id}/read");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('notifications', [
            'id' => $notification->id,
            'is_read' => true,
        ]);
    }

    public function test_can_mark_all_notifications_as_read(): void
    {
        $this->createNotification(['is_read' => false]);
        $this->createNotification(['is_read' => false]);
        $this->createNotification(['is_read' => false]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/notifications/mark-all-read');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // All notifications should be read
        $unreadCount = Notification::where('notifiable_id', $this->user->id)
            ->where('is_read', false)
            ->count();

        $this->assertEquals(0, $unreadCount);
    }

    public function test_can_delete_notification(): void
    {
        $notification = $this->createNotification();

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->deleteJson("/api/v1/notifications/{$notification->id}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseMissing('notifications', [
            'id' => $notification->id,
        ]);
    }

    public function test_cannot_access_other_users_notifications(): void
    {
        $otherUser = User::factory()->create(['is_active' => true]);
        $notification = Notification::create([
            'type' => 'ticket_created',
            'notifiable_type' => User::class,
            'notifiable_id' => $otherUser->id,
            'title' => 'Other user notification',
            'message' => 'This belongs to another user',
            'is_read' => false,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/notifications/{$notification->id}/read");

        $response->assertStatus(404);
    }

    public function test_can_get_notification_counts(): void
    {
        // Create some open tickets
        Ticket::factory()->count(5)->create([
            'client_id' => $this->client->id,
            'status' => 'open',
        ]);

        // Create unread notifications
        $this->createNotification(['is_read' => false]);
        $this->createNotification(['is_read' => false]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/stats/notification-counts');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'open_tickets',
                'unread_messages',
                'pending_approvals',
                'overdue_tickets',
            ]);

        $data = $response->json();
        $this->assertEquals(5, $data['open_tickets']);
        $this->assertEquals(2, $data['unread_messages']);
    }

    public function test_notifications_ordered_by_created_at_desc(): void
    {
        // Create notifications and verify they are ordered by created_at desc
        $n1 = $this->createNotification(['title' => 'First']);
        $n2 = $this->createNotification(['title' => 'Second']);
        $n3 = $this->createNotification(['title' => 'Third']);

        // Update timestamps directly in database
        \DB::table('notifications')->where('id', $n1->id)->update(['created_at' => now()->subHours(2)]);
        \DB::table('notifications')->where('id', $n2->id)->update(['created_at' => now()->subHour()]);
        \DB::table('notifications')->where('id', $n3->id)->update(['created_at' => now()]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/notifications');

        $response->assertStatus(200);

        $data = $response->json('data');
        $this->assertEquals('Third', $data[0]['title']);
        $this->assertEquals('Second', $data[1]['title']);
        $this->assertEquals('First', $data[2]['title']);
    }

    public function test_can_filter_notifications_by_type(): void
    {
        $this->createNotification(['type' => 'ticket_created']);
        $this->createNotification(['type' => 'ticket_created']);
        $this->createNotification(['type' => 'ticket_assigned']);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/notifications?type=ticket_created');

        $response->assertStatus(200);
        $this->assertCount(2, $response->json('data'));
    }

    public function test_unauthenticated_cannot_access_notifications(): void
    {
        $response = $this->getJson('/api/v1/notifications');

        $response->assertStatus(401);
    }

    public function test_notification_with_ticket_reference(): void
    {
        $ticket = Ticket::factory()->create(['client_id' => $this->client->id]);

        $notification = Notification::create([
            'type' => 'ticket_created',
            'notifiable_type' => User::class,
            'notifiable_id' => $this->user->id,
            'ticket_id' => $ticket->id,
            'title' => 'New ticket',
            'message' => 'A new ticket was created',
            'is_read' => false,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/notifications');

        $response->assertStatus(200);

        $data = $response->json('data.0');
        $this->assertEquals($ticket->id, $data['ticket_id']);
    }
}
