<?php

namespace Tests\Unit;

use App\Jobs\SendNotificationJob;
use App\Models\Notification;
use App\Models\Ticket;
use App\Models\User;
use App\Models\Client;
use App\Models\TicketComment;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class NotificationServiceTest extends TestCase
{
    use RefreshDatabase;

    protected NotificationService $notificationService;
    protected User $admin;
    protected User $agent;
    protected Client $client;
    protected Ticket $ticket;

    protected function setUp(): void
    {
        parent::setUp();

        Queue::fake();

        $this->notificationService = new NotificationService();

        $this->admin = User::factory()->create([
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->agent = User::factory()->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        $this->client = Client::factory()->create();

        $this->ticket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => $this->agent->id,
        ]);
    }

    public function test_notify_ticket_created_notifies_all_active_agents(): void
    {
        // Create additional agents
        $agent2 = User::factory()->create(['role' => 'agent', 'is_active' => true]);
        $supervisor = User::factory()->create(['role' => 'supervisor', 'is_active' => true]);
        $inactiveAgent = User::factory()->create(['role' => 'agent', 'is_active' => false]);
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->notificationService->notifyTicketCreated($this->ticket);

        // Should notify admin, agent, agent2, supervisor (4 active staff)
        $this->assertDatabaseCount('notifications', 4);

        // Verify notification content
        $notification = Notification::first();
        $this->assertEquals('ticket_created', $notification->type);
        $this->assertStringContains($this->ticket->ticket_number, $notification->message);
        $this->assertStringContains($this->ticket->subject, $notification->message);
    }

    public function test_notify_ticket_created_dispatches_async_jobs(): void
    {
        config(['notifications.async_enabled' => true]);

        $this->notificationService->notifyTicketCreated($this->ticket);

        Queue::assertPushed(SendNotificationJob::class);
    }

    public function test_notify_ticket_assigned_creates_notification_for_agent(): void
    {
        $this->notificationService->notifyTicketAssigned($this->ticket, $this->agent, $this->admin->id);

        $this->assertDatabaseHas('notifications', [
            'type' => 'ticket_assigned',
            'notifiable_type' => User::class,
            'notifiable_id' => $this->agent->id,
            'ticket_id' => $this->ticket->id,
        ]);

        $notification = Notification::where('type', 'ticket_assigned')->first();
        $this->assertStringContains('assigned to you', $notification->message);
        $this->assertStringContains($this->ticket->ticket_number, $notification->message);
    }

    public function test_notify_comment_added_notifies_assigned_agent_for_client_comment(): void
    {
        $comment = TicketComment::create([
            'ticket_id' => $this->ticket->id,
            'client_id' => $this->client->id,
            'content' => 'Test comment from client',
        ]);

        $this->notificationService->notifyCommentAdded($this->ticket, $comment, $this->client);

        $this->assertDatabaseHas('notifications', [
            'type' => 'comment_added',
            'notifiable_id' => $this->agent->id,
            'ticket_id' => $this->ticket->id,
        ]);
    }

    public function test_notify_comment_added_notifies_admins_for_unassigned_tickets(): void
    {
        $unassignedTicket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => null,
        ]);

        $comment = TicketComment::create([
            'ticket_id' => $unassignedTicket->id,
            'client_id' => $this->client->id,
            'content' => 'Test comment',
        ]);

        $this->notificationService->notifyCommentAdded($unassignedTicket, $comment, $this->client);

        // Admins should be notified about comments on unassigned tickets
        $this->assertDatabaseHas('notifications', [
            'type' => 'comment_added',
            'notifiable_id' => $this->admin->id,
            'ticket_id' => $unassignedTicket->id,
        ]);

        // Regular agents should not be notified
        $this->assertDatabaseMissing('notifications', [
            'type' => 'comment_added',
            'notifiable_id' => $this->agent->id,
            'ticket_id' => $unassignedTicket->id,
        ]);
    }

    public function test_notify_status_changed_notifies_assigned_agent(): void
    {
        $this->notificationService->notifyStatusChanged($this->ticket, 'open', 'pending');

        $this->assertDatabaseHas('notifications', [
            'type' => 'status_changed',
            'notifiable_id' => $this->agent->id,
            'ticket_id' => $this->ticket->id,
        ]);

        $notification = Notification::where('type', 'status_changed')->first();
        $this->assertStringContains('open', $notification->message);
        $this->assertStringContains('pending', $notification->message);
    }

    public function test_notify_status_changed_does_nothing_when_no_assigned_agent(): void
    {
        $unassignedTicket = Ticket::factory()->create([
            'client_id' => $this->client->id,
            'assigned_agent_id' => null,
        ]);

        $this->notificationService->notifyStatusChanged($unassignedTicket, 'open', 'closed');

        $this->assertDatabaseMissing('notifications', [
            'type' => 'status_changed',
            'ticket_id' => $unassignedTicket->id,
        ]);
    }

    public function test_get_unread_count_returns_correct_count(): void
    {
        // Create some notifications for the agent
        Notification::factory()->count(3)->create([
            'notifiable_type' => User::class,
            'notifiable_id' => $this->agent->id,
            'is_read' => false,
        ]);

        // Create read notification
        Notification::factory()->create([
            'notifiable_type' => User::class,
            'notifiable_id' => $this->agent->id,
            'is_read' => true,
        ]);

        // Create notification for different user
        Notification::factory()->create([
            'notifiable_type' => User::class,
            'notifiable_id' => $this->admin->id,
            'is_read' => false,
        ]);

        $count = $this->notificationService->getUnreadCount($this->agent);

        $this->assertEquals(3, $count);
    }

    public function test_get_unread_count_returns_zero_when_no_unread(): void
    {
        $count = $this->notificationService->getUnreadCount($this->agent);

        $this->assertEquals(0, $count);
    }

    public function test_mark_all_as_read_updates_all_unread_notifications(): void
    {
        // Create unread notifications
        Notification::factory()->count(5)->create([
            'notifiable_type' => User::class,
            'notifiable_id' => $this->agent->id,
            'is_read' => false,
            'read_at' => null,
        ]);

        $updated = $this->notificationService->markAllAsRead($this->agent);

        $this->assertEquals(5, $updated);
        $this->assertDatabaseMissing('notifications', [
            'notifiable_id' => $this->agent->id,
            'is_read' => false,
        ]);
    }

    public function test_mark_all_as_read_does_not_affect_other_users(): void
    {
        // Create notifications for both users
        Notification::factory()->create([
            'notifiable_type' => User::class,
            'notifiable_id' => $this->agent->id,
            'is_read' => false,
        ]);

        Notification::factory()->create([
            'notifiable_type' => User::class,
            'notifiable_id' => $this->admin->id,
            'is_read' => false,
        ]);

        $this->notificationService->markAllAsRead($this->agent);

        // Admin's notification should still be unread
        $this->assertDatabaseHas('notifications', [
            'notifiable_id' => $this->admin->id,
            'is_read' => false,
        ]);
    }

    public function test_notification_contains_correct_ticket_data(): void
    {
        $this->notificationService->notifyTicketAssigned($this->ticket, $this->agent, $this->admin->id);

        $notification = Notification::first();

        $this->assertEquals($this->ticket->id, $notification->ticket_id);
        $this->assertArrayHasKey('ticket_number', $notification->data);
        $this->assertArrayHasKey('ticket_id', $notification->data);
        $this->assertEquals($this->ticket->ticket_number, $notification->data['ticket_number']);
        $this->assertEquals($this->ticket->id, $notification->data['ticket_id']);
    }

    public function test_notification_channel_is_database(): void
    {
        $this->notificationService->notifyTicketAssigned($this->ticket, $this->agent);

        $notification = Notification::first();

        $this->assertEquals('database', $notification->channel);
    }

    protected function assertStringContains(string $needle, string $haystack): void
    {
        $this->assertTrue(
            str_contains($haystack, $needle),
            "Failed asserting that '{$haystack}' contains '{$needle}'"
        );
    }
}
