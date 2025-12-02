<?php

namespace App\Http\Controllers\Clients;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Ticket;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class ClientController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Client::query();

        if ($request->has('search') && $request->search) {
            $search = $request->search;
            $query->where(fn($q) => $q->where('name', 'ILIKE', "%{$search}%")
                ->orWhere('email', 'ILIKE', "%{$search}%")
                ->orWhere('company', 'ILIKE', "%{$search}%"));
        }

        if ($request->has('is_vip')) {
            $query->where('is_vip', filter_var($request->is_vip, FILTER_VALIDATE_BOOLEAN));
        }

        // Handle sorting
        $sortBy = $request->get('sort_by', 'created_at');
        $sortDirection = $request->get('sort_direction', 'desc');

        // For ticket-based sorting, we need to use subqueries
        if (in_array($sortBy, ['open', 'closed'])) {
            $statusCondition = $sortBy === 'open'
                ? "status IN ('open', 'pending', 'on_hold')"
                : "status IN ('resolved', 'closed')";

            $query->leftJoin(DB::raw("(
                SELECT client_id, COUNT(*) as ticket_sort_count
                FROM tickets
                WHERE is_deleted = false AND is_archived = false AND {$statusCondition}
                GROUP BY client_id
            ) as ticket_counts"), 'clients.id', '=', 'ticket_counts.client_id')
            ->orderByRaw("COALESCE(ticket_counts.ticket_sort_count, 0) {$sortDirection}")
            ->select('clients.*');
        } elseif ($sortBy === 'created_at') {
            $query->orderBy('created_at', $sortDirection);
        } else {
            // Default sorting by name
            $query->orderBy('name', $sortDirection);
        }

        $clients = $query->paginate($request->get('per_page', 20));

        // Add ticket counts
        $clientIds = collect($clients->items())->pluck('id');
        $ticketCounts = Ticket::whereIn('client_id', $clientIds)
            ->where('is_deleted', false)
            ->where('is_archived', false)
            ->selectRaw("
                client_id,
                COUNT(*) as total,
                SUM(CASE WHEN status IN ('open', 'pending', 'on_hold') THEN 1 ELSE 0 END) as open,
                SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as closed
            ")
            ->groupBy('client_id')
            ->get()
            ->keyBy('client_id');

        $clientsData = $clients->items();
        foreach ($clientsData as $client) {
            $counts = $ticketCounts[$client->id] ?? null;
            // Field names expected by frontend
            $client->total_tickets = $counts ? (int) $counts->total : 0;
            $client->open_tickets = $counts ? (int) $counts->open : 0;
            $client->closed_tickets = $counts ? (int) $counts->closed : 0;
            // Keep backward compatibility
            $client->ticket_count = $client->total_tickets;
            $client->active_ticket_count = $client->open_tickets;
            // Add is_blocked for frontend compatibility (is_blocked = !is_active)
            $client->is_blocked = !$client->is_active;
        }

        // Calculate additional stats for the stats cards
        // is_blocked = !is_active (blocked means not active)
        $blockedCount = Client::where('is_active', false)->count();

        // Customers with pending tickets (status = 'pending')
        $activeSupportCount = Client::whereHas('tickets', function($q) {
            $q->where('status', 'pending')
              ->where('is_deleted', false)
              ->where('is_archived', false);
        })->count();

        // New customers this month
        $newThisMonth = Client::whereMonth('created_at', now()->month)
            ->whereYear('created_at', now()->year)
            ->count();

        // Total tickets across all customers
        $totalTicketsOverall = Ticket::where('is_deleted', false)
            ->where('is_archived', false)
            ->count();

        return response()->json([
            'success' => true,
            'data' => $clientsData,
            'meta' => [
                'current_page' => $clients->currentPage(),
                'per_page' => $clients->perPage(),
                'total' => $clients->total(),
                'last_page' => $clients->lastPage(),
                'blocked_count' => $blockedCount,
                'active_support_count' => $activeSupportCount,
                'new_this_month' => $newThisMonth,
                'total_tickets_overall' => $totalTicketsOverall,
            ]
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:clients',
            'phone' => 'nullable|string|max:50',
            'company' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
            'is_vip' => 'boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $client = Client::create($request->only(['name', 'email', 'phone', 'company', 'notes', 'is_vip']));

        return response()->json(['success' => true, 'data' => $client], 201);
    }

    public function show(string $id): JsonResponse
    {
        $client = Client::find($id);

        if (!$client) {
            return response()->json(['success' => false, 'message' => 'Client not found'], 404);
        }

        // Add ticket statistics
        $stats = Ticket::where('client_id', $id)
            ->where('is_deleted', false)
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status IN ('open', 'pending', 'on_hold') THEN 1 ELSE 0 END) as active,
                SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
                SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed
            ")
            ->first();

        $client->ticket_stats = $stats;
        // Add is_blocked for frontend compatibility
        $client->is_blocked = !$client->is_active;

        return response()->json(['success' => true, 'data' => $client]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $client = Client::find($id);

        if (!$client) {
            return response()->json(['success' => false, 'message' => 'Client not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'name' => 'sometimes|string|max:255',
            'email' => 'sometimes|email|unique:clients,email,' . $id,
            'phone' => 'nullable|string|max:50',
            'company' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
            'is_vip' => 'boolean',
            'is_active' => 'boolean',
            'is_blocked' => 'boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        // Handle is_blocked -> is_active translation (is_blocked = !is_active)
        $data = $request->only(['name', 'email', 'phone', 'company', 'notes', 'is_vip', 'is_active']);
        if ($request->has('is_blocked')) {
            $data['is_active'] = !$request->is_blocked;
        }

        $client->update($data);
        $client->refresh();
        // Add is_blocked for frontend compatibility
        $client->is_blocked = !$client->is_active;

        return response()->json(['success' => true, 'data' => $client]);
    }

    public function destroy(string $id): JsonResponse
    {
        $client = Client::find($id);

        if (!$client) {
            return response()->json(['success' => false, 'message' => 'Client not found'], 404);
        }

        // Soft delete
        $client->delete();

        return response()->json(['success' => true, 'message' => 'Client deleted']);
    }

    public function tickets(string $id): JsonResponse
    {
        $client = Client::find($id);

        if (!$client) {
            return response()->json(['success' => false, 'message' => 'Client not found'], 404);
        }

        $tickets = Ticket::where('client_id', $id)
            ->where('is_deleted', false)
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json(['success' => true, 'data' => $tickets]);
    }

    public function merge(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'primary_id' => 'required|uuid|exists:clients,id',
            'merge_id' => 'required|uuid|exists:clients,id|different:primary_id',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            DB::beginTransaction();

            // Move all tickets to primary client
            Ticket::where('client_id', $request->merge_id)->update(['client_id' => $request->primary_id]);

            // Delete merged client
            Client::find($request->merge_id)->delete();

            DB::commit();

            return response()->json(['success' => true, 'message' => 'Clients merged successfully']);
        } catch (\Exception $e) {
            DB::rollback();
            return response()->json(['success' => false, 'message' => 'Merge failed'], 500);
        }
    }
}
