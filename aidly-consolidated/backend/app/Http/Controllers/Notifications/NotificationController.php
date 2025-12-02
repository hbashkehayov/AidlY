<?php

namespace App\Http\Controllers\Notifications;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Ticket;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Carbon\Carbon;

class NotificationController extends Controller
{
    protected NotificationService $notificationService;

    public function __construct(NotificationService $notificationService)
    {
        $this->notificationService = $notificationService;
    }

    public function index(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');

        $query = Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $authUser['id']);

        if ($request->get('unread_only')) {
            $query->where('is_read', false);
        }

        if ($request->has('type')) {
            $query->where('type', $request->type);
        }

        $notifications = $query->orderBy('created_at', 'desc')
            ->paginate($request->get('per_page', 20));

        return response()->json([
            'success' => true,
            'data' => $notifications->items(),
            'meta' => [
                'current_page' => $notifications->currentPage(),
                'per_page' => $notifications->perPage(),
                'total' => $notifications->total(),
                'last_page' => $notifications->lastPage(),
            ]
        ]);
    }

    public function stats(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');

        $stats = [
            'total' => Notification::where('notifiable_type', User::class)
                ->where('notifiable_id', $authUser['id'])->count(),
            'unread' => Notification::where('notifiable_type', User::class)
                ->where('notifiable_id', $authUser['id'])
                ->where('is_read', false)->count(),
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    public function markAsRead(Request $request, string $id): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');

        $notification = Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $authUser['id'])
            ->find($id);

        if (!$notification) {
            return response()->json(['success' => false, 'message' => 'Notification not found'], 404);
        }

        $notification->markAsRead();

        return response()->json(['success' => true, 'message' => 'Notification marked as read']);
    }

    public function markAllAsRead(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        $user = User::find($authUser['id']);

        $count = $this->notificationService->markAllAsRead($user);

        return response()->json(['success' => true, 'message' => "{$count} notifications marked as read"]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');

        $notification = Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $authUser['id'])
            ->find($id);

        if (!$notification) {
            return response()->json(['success' => false, 'message' => 'Notification not found'], 404);
        }

        $notification->delete();

        return response()->json(['success' => true, 'message' => 'Notification deleted']);
    }

    public function counts(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        $isAdmin = $authUser['role'] === 'admin';
        $currentUserId = $authUser['id'];

        // Open tickets - apply role-based visibility (agents only see their own + unassigned)
        $openTicketsQuery = Ticket::active()->where('status', 'open');
        if (!$isAdmin) {
            $openTicketsQuery->where(function ($q) use ($currentUserId) {
                $q->where('assigned_agent_id', $currentUserId)
                  ->orWhereNull('assigned_agent_id');
            });
        }
        $openTickets = $openTicketsQuery->count();

        // Unread notifications
        $unreadMessages = Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $currentUserId)
            ->where('is_read', false)
            ->count();

        // Pending approvals (could be tickets awaiting review - for now 0)
        $pendingApprovals = 0;

        // Overdue tickets (open for more than 24 hours) - apply same visibility filter
        $overdueQuery = Ticket::active()
            ->where('status', 'open')
            ->where('created_at', '<', Carbon::now()->subHours(24));
        if (!$isAdmin) {
            $overdueQuery->where(function ($q) use ($currentUserId) {
                $q->where('assigned_agent_id', $currentUserId)
                  ->orWhereNull('assigned_agent_id');
            });
        }
        $overdueTickets = $overdueQuery->count();

        return response()->json([
            'open_tickets' => $openTickets,
            'unread_messages' => $unreadMessages,
            'pending_approvals' => $pendingApprovals,
            'overdue_tickets' => $overdueTickets,
        ]);
    }

    public function unread(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');

        $notifications = Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $authUser['id'])
            ->where('is_read', false)
            ->orderBy('created_at', 'desc')
            ->paginate($request->get('per_page', 20));

        return response()->json([
            'success' => true,
            'data' => $notifications->items(),
            'meta' => [
                'current_page' => $notifications->currentPage(),
                'per_page' => $notifications->perPage(),
                'total' => $notifications->total(),
                'last_page' => $notifications->lastPage(),
            ]
        ]);
    }

    public function markAsUnread(Request $request, string $id): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');

        $notification = Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $authUser['id'])
            ->find($id);

        if (!$notification) {
            return response()->json(['success' => false, 'message' => 'Notification not found'], 404);
        }

        $notification->update(['is_read' => false, 'read_at' => null]);

        return response()->json(['success' => true, 'message' => 'Notification marked as unread']);
    }

    public function markMultipleAsRead(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');

        $ids = $request->get('ids', []);

        if (empty($ids)) {
            return response()->json(['success' => false, 'message' => 'No notification IDs provided'], 422);
        }

        $count = Notification::where('notifiable_type', User::class)
            ->where('notifiable_id', $authUser['id'])
            ->whereIn('id', $ids)
            ->where('is_read', false)
            ->update(['is_read' => true, 'read_at' => now()]);

        return response()->json(['success' => true, 'message' => "{$count} notifications marked as read"]);
    }

    public function ticketAssignedWebhook(Request $request): JsonResponse
    {
        $validator = \Illuminate\Support\Facades\Validator::make($request->all(), [
            'ticket_id' => 'required|uuid|exists:tickets,id',
            'agent_id' => 'required|exists:users,id',
            'assigned_by' => 'nullable|exists:users,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $ticket = Ticket::find($request->ticket_id);
        $agent = User::find($request->agent_id);

        if ($ticket && $agent) {
            $this->notificationService->notifyTicketAssigned($ticket, $agent, $request->assigned_by);
        }

        return response()->json(['success' => true, 'message' => 'Webhook processed']);
    }
}
