<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\Ticket;
use App\Models\User;
use App\Jobs\SendNotificationJob;
use Illuminate\Support\Facades\Log;

class NotificationService
{
    public function notifyTicketCreated(Ticket $ticket): void
    {
        // Notify all active agents about new ticket
        $agents = User::where('is_active', true)
            ->whereIn('role', ['admin', 'supervisor', 'agent'])
            ->get();

        foreach ($agents as $agent) {
            $this->createNotification(
                'ticket_created',
                $agent,
                $ticket,
                'New Ticket Created',
                "New ticket #{$ticket->ticket_number}: {$ticket->subject}"
            );
        }
    }

    public function notifyTicketAssigned(Ticket $ticket, User $agent, ?int $assignedBy = null): void
    {
        $this->createNotification(
            'ticket_assigned',
            $agent,
            $ticket,
            'Ticket Assigned to You',
            "Ticket #{$ticket->ticket_number} has been assigned to you: {$ticket->subject}"
        );
    }

    public function notifyCommentAdded(Ticket $ticket, $comment, $author): void
    {
        // Notify assigned agent if comment is from client
        if ($comment->client_id && $ticket->assignedAgent) {
            $this->createNotification(
                'comment_added',
                $ticket->assignedAgent,
                $ticket,
                'New Reply on Ticket',
                "Client replied to ticket #{$ticket->ticket_number}"
            );
        }

        // Notify assigned agent if comment is from another agent (not themselves)
        if ($comment->user_id && $ticket->assignedAgent && $comment->user_id !== $ticket->assigned_agent_id) {
            $authorName = $author?->name ?? 'An agent';
            $this->createNotification(
                'comment_added',
                $ticket->assignedAgent,
                $ticket,
                'New Comment on Assigned Ticket',
                "{$authorName} commented on ticket #{$ticket->ticket_number}"
            );
        }

        // Notify admins/supervisors about new comments on unassigned tickets
        if (!$ticket->assigned_agent_id && $comment->client_id) {
            $admins = User::where('is_active', true)
                ->whereIn('role', ['admin', 'supervisor'])
                ->get();

            foreach ($admins as $admin) {
                $this->createNotification(
                    'comment_added',
                    $admin,
                    $ticket,
                    'New Reply on Unassigned Ticket',
                    "Client replied to unassigned ticket #{$ticket->ticket_number}"
                );
            }
        }
    }

    public function notifyStatusChanged(Ticket $ticket, string $oldStatus, string $newStatus): void
    {
        if ($ticket->assignedAgent) {
            $this->createNotification(
                'status_changed',
                $ticket->assignedAgent,
                $ticket,
                'Ticket Status Changed',
                "Ticket #{$ticket->ticket_number} status changed from {$oldStatus} to {$newStatus}"
            );
        }
    }

    protected function createNotification(
        string $type,
        User $user,
        Ticket $ticket,
        string $title,
        string $message,
        array $data = []
    ): Notification {
        $notification = Notification::create([
            'type' => $type,
            'notifiable_type' => User::class,
            'notifiable_id' => $user->id,
            'ticket_id' => $ticket->id,
            'title' => $title,
            'message' => $message,
            'data' => array_merge([
                'ticket_number' => $ticket->ticket_number,
                'ticket_id' => $ticket->id,
            ], $data),
            'channel' => 'database',
        ]);

        // Dispatch async job for external notifications (email, slack, etc.)
        if (config('notifications.async_enabled', true)) {
            SendNotificationJob::dispatch($notification)->onQueue('notifications');
        }

        return $notification;
    }

    public function getUnreadCount(User $user): int
    {
        return Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $user->id)
            ->where('is_read', false)
            ->count();
    }

    public function markAllAsRead(User $user): int
    {
        return Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $user->id)
            ->where('is_read', false)
            ->update(['is_read' => true, 'read_at' => now()]);
    }
}
