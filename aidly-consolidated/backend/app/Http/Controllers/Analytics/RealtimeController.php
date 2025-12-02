<?php

namespace App\Http\Controllers\Analytics;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class RealtimeController extends Controller
{
    public function currentStats(): JsonResponse
    {
        $stats = [
            'active_tickets' => Ticket::active()->whereIn('status', ['open', 'pending'])->count(),
            'tickets_today' => Ticket::whereDate('created_at', today())->count(),
            'resolved_today' => Ticket::where('status', 'resolved')->whereDate('resolved_at', today())->count(),
            'unassigned' => Ticket::active()->whereNull('assigned_agent_id')->count(),
            'active_agents' => Cache::get('active_agents_count', User::where('role', 'agent')->where('is_active', true)->count()),
            'avg_response_time' => $this->calculateAvgResponseTime(),
            'queue_size' => Ticket::active()->where('status', 'open')->count(),
            'timestamp' => now()->toIso8601String(),
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    public function activeAgents(): JsonResponse
    {
        // Get agents with recent activity (would use presence in production)
        $agents = User::whereIn('role', ['agent', 'supervisor'])
            ->where('is_active', true)
            ->get(['id', 'name', 'email', 'role', 'avatar_url'])
            ->map(function ($agent) {
                $assignedCount = Ticket::active()
                    ->where('assigned_agent_id', $agent->id)
                    ->whereIn('status', ['open', 'pending'])
                    ->count();

                return [
                    'id' => $agent->id,
                    'name' => $agent->name,
                    'email' => $agent->email,
                    'role' => $agent->role,
                    'avatar' => $agent->avatar_url,
                    'status' => 'online', // In production, use presence tracking
                    'assigned_tickets' => $assignedCount,
                    'last_activity' => now()->subMinutes(rand(1, 30))->toIso8601String(),
                ];
            });

        return response()->json(['success' => true, 'data' => $agents]);
    }

    public function queueStatus(): JsonResponse
    {
        $status = [
            'total_in_queue' => Ticket::active()->whereIn('status', ['open', 'pending'])->count(),
            'by_priority' => [
                'urgent' => Ticket::active()->where('status', 'open')->where('priority', 'urgent')->count(),
                'high' => Ticket::active()->where('status', 'open')->where('priority', 'high')->count(),
                'medium' => Ticket::active()->where('status', 'open')->where('priority', 'medium')->count(),
                'low' => Ticket::active()->where('status', 'open')->where('priority', 'low')->count(),
            ],
            'oldest_ticket' => Ticket::active()->where('status', 'open')->orderBy('created_at', 'asc')->value('created_at'),
            'avg_wait_time' => $this->calculateAvgWaitTime(),
            'agents_available' => User::where('role', 'agent')->where('is_active', true)->count(),
            'timestamp' => now()->toIso8601String(),
        ];

        return response()->json(['success' => true, 'data' => $status]);
    }

    protected function calculateAvgResponseTime(): ?int
    {
        $tickets = Ticket::whereNotNull('first_response_at')
            ->whereDate('created_at', '>=', now()->subDays(7))
            ->get(['created_at', 'first_response_at']);

        if ($tickets->isEmpty()) {
            return null;
        }

        $totalMinutes = $tickets->sum(function ($ticket) {
            return $ticket->created_at->diffInMinutes($ticket->first_response_at);
        });

        return (int) round($totalMinutes / $tickets->count());
    }

    protected function calculateAvgWaitTime(): ?int
    {
        $openTickets = Ticket::active()->where('status', 'open')->get(['created_at']);

        if ($openTickets->isEmpty()) {
            return 0;
        }

        $totalMinutes = $openTickets->sum(function ($ticket) {
            return $ticket->created_at->diffInMinutes(now());
        });

        return (int) round($totalMinutes / $openTickets->count());
    }
}
