<?php

namespace App\Http\Controllers\Analytics;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\User;
use App\Models\Client;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

class AnalyticsController extends Controller
{
    public function dashboardStats(Request $request): JsonResponse
    {
        $period = $request->get('period', 'week');
        $startDate = $this->getStartDate($period);
        $previousStartDate = $this->getStartDate($period === 'week' ? 'month' : 'quarter');

        // Current period counts
        $openTickets = Ticket::active()->where('status', 'open')->count();
        $pendingTickets = Ticket::active()->whereIn('status', ['pending', 'on_hold'])->count();
        $resolvedTickets = Ticket::active()->where('status', 'resolved')->count();
        $closedTickets = Ticket::active()->where('status', 'closed')->count();
        $totalTickets = Ticket::active()->count();

        // Previous period counts for comparison
        $prevOpenTickets = Ticket::active()
            ->where('status', 'open')
            ->where('created_at', '<', $startDate)
            ->where('created_at', '>=', $previousStartDate)
            ->count();
        $prevPendingTickets = Ticket::active()
            ->whereIn('status', ['pending', 'on_hold'])
            ->where('created_at', '<', $startDate)
            ->where('created_at', '>=', $previousStartDate)
            ->count();
        $prevResolvedTickets = Ticket::active()
            ->where('status', 'resolved')
            ->where('resolved_at', '<', $startDate)
            ->where('resolved_at', '>=', $previousStartDate)
            ->count();

        // Calculate percentage changes
        $openChange = $prevOpenTickets > 0 ? round((($openTickets - $prevOpenTickets) / $prevOpenTickets) * 100, 1) : 0;
        $pendingChange = $prevPendingTickets > 0 ? round((($pendingTickets - $prevPendingTickets) / $prevPendingTickets) * 100, 1) : 0;
        $resolvedChange = $prevResolvedTickets > 0 ? round((($resolvedTickets - $prevResolvedTickets) / $prevResolvedTickets) * 100, 1) : 0;

        // Response times
        $responseTimes = $this->getAverageResponseTimes($startDate);
        $avgResponseHours = $responseTimes['avg_first_response_hours'];
        $avgResponseTimeFormatted = $avgResponseHours > 0 ? round($avgResponseHours, 1) . ' hrs' : '0 hrs';

        // Priority distribution
        $priorityDistribution = Ticket::active()
            ->whereIn('status', ['open', 'pending', 'on_hold'])
            ->selectRaw('priority, COUNT(*) as count')
            ->groupBy('priority')
            ->get()
            ->map(function ($item) {
                return [
                    'priority' => $item->priority,
                    'count' => $item->count,
                ];
            })
            ->toArray();

        // Ensure all priorities are represented
        $allPriorities = ['low', 'medium', 'high', 'urgent'];
        $existingPriorities = array_column($priorityDistribution, 'priority');
        foreach ($allPriorities as $priority) {
            if (!in_array($priority, $existingPriorities)) {
                $priorityDistribution[] = ['priority' => $priority, 'count' => 0];
            }
        }

        $stats = [
            // Flattened structure for frontend compatibility
            'open_tickets' => $openTickets,
            'open_tickets_change' => $openChange,
            'pending_tickets' => $pendingTickets,
            'pending_tickets_change' => $pendingChange,
            'resolved_tickets' => $resolvedTickets,
            'resolved_tickets_change' => $resolvedChange,
            'closed_tickets' => $closedTickets,
            'total_tickets' => $totalTickets,
            'avg_response_time' => $avgResponseTimeFormatted,
            'avg_response_time_change' => 0, // Would need historical data to calculate
            'priority_distribution' => $priorityDistribution,
            // Keep nested structure for backward compatibility
            'tickets' => [
                'total' => $totalTickets,
                'open' => $openTickets,
                'pending' => $pendingTickets,
                'resolved' => $resolvedTickets,
                'closed' => $closedTickets,
                'new_in_period' => Ticket::active()->where('created_at', '>=', $startDate)->count(),
            ],
            'clients' => [
                'total' => Client::count(),
                'active' => Client::where('is_active', true)->count(),
                'new_in_period' => Client::where('created_at', '>=', $startDate)->count(),
            ],
            'agents' => [
                'total' => User::where('is_active', true)->whereIn('role', ['admin', 'supervisor', 'agent'])->count(),
                'with_open_tickets' => Ticket::active()
                    ->whereIn('status', ['open', 'pending', 'on_hold'])
                    ->whereNotNull('assigned_agent_id')
                    ->distinct('assigned_agent_id')
                    ->count('assigned_agent_id'),
            ],
            'response_times' => $responseTimes,
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    public function trends(Request $request): JsonResponse
    {
        $days = $request->get('days', 7);
        $startDate = Carbon::now()->subDays($days);

        // Get created tickets by date
        $created = Ticket::active()
            ->where('created_at', '>=', $startDate)
            ->selectRaw("DATE(created_at) as date, COUNT(*) as count")
            ->groupBy('date')
            ->pluck('count', 'date')
            ->toArray();

        // Get resolved tickets by date
        $resolved = Ticket::active()
            ->where('resolved_at', '>=', $startDate)
            ->whereNotNull('resolved_at')
            ->selectRaw("DATE(resolved_at) as date, COUNT(*) as count")
            ->groupBy('date')
            ->pluck('count', 'date')
            ->toArray();

        // Get open tickets by date (tickets created but not yet resolved on that date)
        $open = Ticket::active()
            ->where('created_at', '>=', $startDate)
            ->whereIn('status', ['open', 'pending', 'on_hold'])
            ->selectRaw("DATE(created_at) as date, COUNT(*) as count")
            ->groupBy('date')
            ->pluck('count', 'date')
            ->toArray();

        // Build array for each day in the period
        $trends = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $date = Carbon::now()->subDays($i)->format('Y-m-d');
            $trends[] = [
                'date' => $date,
                'tickets' => $created[$date] ?? 0,
                'resolved' => $resolved[$date] ?? 0,
                'open' => $open[$date] ?? 0,
            ];
        }

        return response()->json([
            'success' => true,
            'data' => $trends
        ]);
    }

    public function agentPerformance(Request $request): JsonResponse
    {
        $period = $request->get('period', 'week');
        $startDate = $this->getStartDate($period);

        $agents = User::where('is_active', true)
            ->whereIn('role', ['admin', 'supervisor', 'agent'])
            ->get();

        $performance = [];

        foreach ($agents as $agent) {
            $tickets = Ticket::active()
                ->where('assigned_agent_id', $agent->id)
                ->where('created_at', '>=', $startDate);

            $resolved = (clone $tickets)->where('status', 'resolved')->count();
            $total = $tickets->count();

            $performance[] = [
                'agent_id' => $agent->id,
                'name' => $agent->name,
                'email' => $agent->email,
                'tickets_assigned' => $total,
                'tickets_resolved' => $resolved,
                'resolution_rate' => $total > 0 ? round(($resolved / $total) * 100, 1) : 0,
                'open_tickets' => Ticket::active()
                    ->where('assigned_agent_id', $agent->id)
                    ->whereIn('status', ['open', 'pending', 'on_hold'])
                    ->count(),
            ];
        }

        return response()->json(['success' => true, 'data' => $performance]);
    }

    public function agentQueue(Request $request): JsonResponse
    {
        $agentId = $request->get('agent_id');
        $authUser = $request->attributes->get('auth_user');

        if (!$agentId) {
            $agentId = $authUser['id'];
        }

        $tickets = Ticket::active()
            ->where('assigned_agent_id', $agentId)
            ->whereIn('status', ['open', 'pending', 'on_hold'])
            ->orderByRaw("CASE priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 END")
            ->orderBy('created_at', 'asc')
            ->limit(20)
            ->get(['id', 'ticket_number', 'subject', 'status', 'priority', 'created_at']);

        return response()->json(['success' => true, 'data' => $tickets]);
    }

    public function slaCompliance(Request $request): JsonResponse
    {
        $period = $request->get('period', 'week');
        $startDate = $this->getStartDate($period);

        // For this simplified version, SLA is based on response time (24 hours)
        $totalResolved = Ticket::active()
            ->where('resolved_at', '>=', $startDate)
            ->whereNotNull('resolved_at')
            ->count();

        $withinSla = Ticket::active()
            ->where('resolved_at', '>=', $startDate)
            ->whereNotNull('resolved_at')
            ->whereRaw('resolved_at - created_at <= INTERVAL \'24 hours\'')
            ->count();

        return response()->json([
            'success' => true,
            'data' => [
                'total_resolved' => $totalResolved,
                'within_sla' => $withinSla,
                'compliance_rate' => $totalResolved > 0 ? round(($withinSla / $totalResolved) * 100, 1) : 100,
            ]
        ]);
    }

    protected function getStartDate(string $period): Carbon
    {
        return match ($period) {
            'day' => Carbon::now()->subDay(),
            'week' => Carbon::now()->subWeek(),
            'month' => Carbon::now()->subMonth(),
            'quarter' => Carbon::now()->subQuarter(),
            'year' => Carbon::now()->subYear(),
            default => Carbon::now()->subWeek(),
        };
    }

    protected function getAverageResponseTimes(Carbon $startDate): array
    {
        $avgFirstResponse = DB::table('tickets')
            ->where('is_deleted', false)
            ->where('is_archived', false)
            ->where('created_at', '>=', $startDate)
            ->whereNotNull('first_response_at')
            ->selectRaw('AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 3600) as hours')
            ->first();

        $avgResolution = DB::table('tickets')
            ->where('is_deleted', false)
            ->where('is_archived', false)
            ->where('created_at', '>=', $startDate)
            ->whereNotNull('resolved_at')
            ->selectRaw('AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600) as hours')
            ->first();

        return [
            'avg_first_response_hours' => round($avgFirstResponse->hours ?? 0, 1),
            'avg_resolution_hours' => round($avgResolution->hours ?? 0, 1),
        ];
    }

    public function activity(Request $request): JsonResponse
    {
        $days = $request->get('days', 7);
        $startDate = Carbon::now()->subDays($days);

        // Get recent ticket activity
        $ticketActivity = Ticket::active()
            ->where('updated_at', '>=', $startDate)
            ->selectRaw("DATE(updated_at) as date, COUNT(*) as count")
            ->groupBy('date')
            ->orderBy('date', 'desc')
            ->pluck('count', 'date')
            ->toArray();

        // Get comment activity
        $commentActivity = DB::table('ticket_comments')
            ->where('created_at', '>=', $startDate)
            ->selectRaw("DATE(created_at) as date, COUNT(*) as count")
            ->groupBy('date')
            ->orderBy('date', 'desc')
            ->pluck('count', 'date')
            ->toArray();

        $activity = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $date = Carbon::now()->subDays($i)->format('Y-m-d');
            $activity[] = [
                'date' => $date,
                'tickets' => $ticketActivity[$date] ?? 0,
                'comments' => $commentActivity[$date] ?? 0,
            ];
        }

        return response()->json(['success' => true, 'data' => $activity]);
    }

    public function agentStats(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        $agentId = $request->get('agent_id', $authUser['id']);

        // Count active tickets assigned to agent
        $assignedToMe = Ticket::active()->where('assigned_agent_id', $agentId)
            ->whereIn('status', ['open', 'pending', 'on_hold'])
            ->count();

        // Count resolved today
        $resolvedToday = Ticket::where('assigned_agent_id', $agentId)
            ->where('status', 'resolved')
            ->whereDate('resolved_at', today())
            ->count();

        // Count comments/replies sent today by this agent
        $activeReplies = \App\Models\TicketComment::where('user_id', $agentId)
            ->whereDate('created_at', today())
            ->count();

        // Get average response time (formatted)
        $avgResponseTime = $this->getAgentAvgResolutionTime($agentId);

        $stats = [
            'assigned_to_me' => $assignedToMe,
            'resolved_today' => $resolvedToday,
            'avg_response_time' => $avgResponseTime,
            'active_replies' => $activeReplies,
            // Keep old field names for backward compatibility
            'total_assigned' => $assignedToMe,
            'open' => $assignedToMe,
            'resolved_this_week' => Ticket::where('assigned_agent_id', $agentId)
                ->where('status', 'resolved')
                ->where('resolved_at', '>=', Carbon::now()->startOfWeek())->count(),
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    public function agentActivity(Request $request): JsonResponse
    {
        $days = $request->get('days', 7);
        $startDate = Carbon::now()->subDays($days);

        $agents = User::where('is_active', true)
            ->whereIn('role', ['admin', 'supervisor', 'agent'])
            ->get();

        $activity = $agents->map(function ($agent) use ($startDate) {
            $ticketsResolved = Ticket::active()
                ->where('assigned_agent_id', $agent->id)
                ->where('status', 'resolved')
                ->where('resolved_at', '>=', $startDate)
                ->count();

            $comments = DB::table('ticket_comments')
                ->where('user_id', $agent->id)
                ->where('created_at', '>=', $startDate)
                ->count();

            return [
                'agent_id' => $agent->id,
                'name' => $agent->name,
                'tickets_resolved' => $ticketsResolved,
                'comments' => $comments,
            ];
        });

        return response()->json(['success' => true, 'data' => $activity]);
    }

    public function agentProductivity(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        $agentId = $request->get('agent_id', $authUser['id']);

        // Get start of week (Monday)
        $startOfWeek = Carbon::now()->startOfWeek();

        // Total resolved this week
        $totalThisWeek = Ticket::where('assigned_agent_id', $agentId)
            ->where('status', 'resolved')
            ->where('resolved_at', '>=', $startOfWeek)
            ->count();

        // Build week data (Mon-Sun)
        $weekData = [];
        for ($i = 0; $i < 7; $i++) {
            $date = $startOfWeek->copy()->addDays($i);
            $dayCount = Ticket::where('assigned_agent_id', $agentId)
                ->where('status', 'resolved')
                ->whereDate('resolved_at', $date)
                ->count();

            $weekData[] = [
                'date' => $date->format('Y-m-d'),
                'day' => $date->format('D'),
                'count' => $dayCount,
                'is_today' => $date->isToday(),
            ];
        }

        // Calculate streak (consecutive days with at least 1 resolved ticket)
        $streakDays = 0;
        $checkDate = Carbon::now();
        while (true) {
            $dayCount = Ticket::where('assigned_agent_id', $agentId)
                ->where('status', 'resolved')
                ->whereDate('resolved_at', $checkDate)
                ->count();

            if ($dayCount > 0) {
                $streakDays++;
                $checkDate->subDay();
            } else {
                break;
            }

            // Limit check to last 30 days
            if ($streakDays >= 30) break;
        }

        $productivity = [
            'total_this_week' => $totalThisWeek,
            'streak_days' => $streakDays,
            'week_data' => $weekData,
        ];

        return response()->json(['success' => true, 'data' => $productivity]);
    }

    public function agentReplies(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        $agentId = $request->get('agent_id', $authUser['id']);
        $limit = $request->get('limit', 10);

        // Get recent client replies on tickets assigned to this agent
        $replies = \App\Models\TicketComment::whereHas('ticket', function ($query) use ($agentId) {
                $query->where('assigned_agent_id', $agentId)
                    ->where('is_deleted', false)
                    ->where('is_archived', false);
            })
            ->whereNotNull('client_id')  // Only client replies (not agent/user replies)
            ->where('is_internal_note', false)
            ->with(['ticket:id,ticket_number,subject,priority', 'client:id,name,email'])
            ->orderBy('created_at', 'desc')
            ->limit($limit)
            ->get();

        $formattedReplies = $replies->map(function ($comment) {
            return [
                'id' => $comment->id,
                'ticket_id' => $comment->ticket_id,
                'ticket_number' => $comment->ticket?->ticket_number,
                'ticket_subject' => $comment->ticket?->subject,
                'ticket_priority' => $comment->ticket?->priority,
                'client_name' => $comment->client?->name ?? 'Unknown Client',
                'client_email' => $comment->client?->email ?? '',
                'content_preview' => \Illuminate\Support\Str::limit(strip_tags($comment->content ?? $comment->body_plain ?? ''), 200),
                'timestamp' => $comment->created_at->diffForHumans(),
                'created_at' => $comment->created_at->toISOString(),
            ];
        });

        return response()->json(['success' => true, 'data' => $formattedReplies]);
    }

    public function recentStats(Request $request): JsonResponse
    {
        $stats = [
            'tickets_today' => Ticket::active()->whereDate('created_at', today())->count(),
            'tickets_this_week' => Ticket::active()
                ->where('created_at', '>=', Carbon::now()->startOfWeek())->count(),
            'resolved_today' => Ticket::active()
                ->where('status', 'resolved')
                ->whereDate('resolved_at', today())->count(),
            'resolved_this_week' => Ticket::active()
                ->where('status', 'resolved')
                ->where('resolved_at', '>=', Carbon::now()->startOfWeek())->count(),
            'new_clients_today' => Client::whereDate('created_at', today())->count(),
            'new_clients_this_week' => Client::where('created_at', '>=', Carbon::now()->startOfWeek())->count(),
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    protected function getAgentAvgResolutionTime($agentId): ?float
    {
        $result = DB::table('tickets')
            ->where('is_deleted', false)
            ->where('is_archived', false)
            ->where('assigned_agent_id', $agentId)
            ->whereNotNull('resolved_at')
            ->where('resolved_at', '>=', Carbon::now()->subDays(30))
            ->selectRaw('AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600) as hours')
            ->first();

        return $result->hours ? round($result->hours, 1) : null;
    }
}
