<?php

namespace App\Http\Controllers\Analytics;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\User;
use App\Models\Client;
use App\Models\TicketComment;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class MetricsController extends Controller
{
    public function ticketMetrics(Request $request): JsonResponse
    {
        $startDate = $request->get('start_date', now()->subDays(30)->toDateString());
        $endDate = $request->get('end_date', now()->toDateString());

        $tickets = Ticket::whereBetween('created_at', [$startDate, $endDate]);

        $metrics = [
            'total_created' => (clone $tickets)->count(),
            'total_resolved' => (clone $tickets)->where('status', 'resolved')->count(),
            'total_closed' => (clone $tickets)->where('status', 'closed')->count(),
            'avg_resolution_time' => $this->calculateAvgResolutionTime($startDate, $endDate),
            'first_response_time' => $this->calculateFirstResponseTime($startDate, $endDate),
            'by_priority' => [
                'urgent' => (clone $tickets)->where('priority', 'urgent')->count(),
                'high' => (clone $tickets)->where('priority', 'high')->count(),
                'medium' => (clone $tickets)->where('priority', 'medium')->count(),
                'low' => (clone $tickets)->where('priority', 'low')->count(),
            ],
            'by_source' => (clone $tickets)->selectRaw('source, count(*) as count')
                ->groupBy('source')->pluck('count', 'source'),
            'daily_volume' => $this->getDailyVolume($startDate, $endDate),
            'period' => ['start' => $startDate, 'end' => $endDate],
        ];

        return response()->json(['success' => true, 'data' => $metrics]);
    }

    public function agentMetrics(Request $request): JsonResponse
    {
        $startDate = $request->get('start_date', now()->subDays(30)->toDateString());
        $endDate = $request->get('end_date', now()->toDateString());

        $agents = User::whereIn('role', ['agent', 'supervisor'])
            ->where('is_active', true)
            ->get();

        $metrics = $agents->map(function ($agent) use ($startDate, $endDate) {
            $tickets = Ticket::where('assigned_agent_id', $agent->id)
                ->whereBetween('created_at', [$startDate, $endDate]);

            $comments = TicketComment::where('user_id', $agent->id)
                ->whereBetween('created_at', [$startDate, $endDate]);

            return [
                'agent_id' => $agent->id,
                'agent_name' => $agent->name,
                'tickets_assigned' => (clone $tickets)->count(),
                'tickets_resolved' => (clone $tickets)->where('status', 'resolved')->count(),
                'comments_made' => $comments->count(),
                'avg_resolution_time' => $this->calculateAgentResolutionTime($agent->id, $startDate, $endDate),
                'current_workload' => Ticket::where('assigned_agent_id', $agent->id)
                    ->whereIn('status', ['open', 'pending'])->count(),
            ];
        });

        return response()->json(['success' => true, 'data' => $metrics]);
    }

    public function clientMetrics(Request $request): JsonResponse
    {
        $startDate = $request->get('start_date', now()->subDays(30)->toDateString());
        $endDate = $request->get('end_date', now()->toDateString());

        $metrics = [
            'total_clients' => Client::count(),
            'new_clients' => Client::whereBetween('created_at', [$startDate, $endDate])->count(),
            'vip_clients' => Client::where('is_vip', true)->count(),
            'clients_with_tickets' => Client::whereHas('tickets', function ($q) use ($startDate, $endDate) {
                $q->whereBetween('created_at', [$startDate, $endDate]);
            })->count(),
            'top_clients' => $this->getTopClients($startDate, $endDate),
            'avg_tickets_per_client' => $this->calculateAvgTicketsPerClient($startDate, $endDate),
            'period' => ['start' => $startDate, 'end' => $endDate],
        ];

        return response()->json(['success' => true, 'data' => $metrics]);
    }

    protected function calculateAvgResolutionTime($startDate, $endDate): ?int
    {
        $tickets = Ticket::whereNotNull('resolved_at')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->get(['created_at', 'resolved_at']);

        if ($tickets->isEmpty()) return null;

        $totalHours = $tickets->sum(fn($t) => $t->created_at->diffInHours($t->resolved_at));
        return (int) round($totalHours / $tickets->count());
    }

    protected function calculateFirstResponseTime($startDate, $endDate): ?int
    {
        $tickets = Ticket::whereNotNull('first_response_at')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->get(['created_at', 'first_response_at']);

        if ($tickets->isEmpty()) return null;

        $totalMinutes = $tickets->sum(fn($t) => $t->created_at->diffInMinutes($t->first_response_at));
        return (int) round($totalMinutes / $tickets->count());
    }

    protected function calculateAgentResolutionTime($agentId, $startDate, $endDate): ?int
    {
        $tickets = Ticket::where('assigned_agent_id', $agentId)
            ->whereNotNull('resolved_at')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->get(['created_at', 'resolved_at']);

        if ($tickets->isEmpty()) return null;

        $totalHours = $tickets->sum(fn($t) => $t->created_at->diffInHours($t->resolved_at));
        return (int) round($totalHours / $tickets->count());
    }

    protected function getDailyVolume($startDate, $endDate): array
    {
        return Ticket::whereBetween('created_at', [$startDate, $endDate])
            ->selectRaw('DATE(created_at) as date, count(*) as count')
            ->groupBy('date')
            ->orderBy('date')
            ->pluck('count', 'date')
            ->toArray();
    }

    protected function getTopClients($startDate, $endDate, $limit = 10): array
    {
        return Client::withCount(['tickets' => function ($q) use ($startDate, $endDate) {
            $q->whereBetween('created_at', [$startDate, $endDate]);
        }])
            ->orderBy('tickets_count', 'desc')
            ->limit($limit)
            ->get(['id', 'name', 'email', 'is_vip'])
            ->toArray();
    }

    protected function calculateAvgTicketsPerClient($startDate, $endDate): float
    {
        $clientsWithTickets = Client::whereHas('tickets', function ($q) use ($startDate, $endDate) {
            $q->whereBetween('created_at', [$startDate, $endDate]);
        })->count();

        if ($clientsWithTickets === 0) return 0;

        $totalTickets = Ticket::whereBetween('created_at', [$startDate, $endDate])->count();
        return round($totalTickets / $clientsWithTickets, 2);
    }
}
