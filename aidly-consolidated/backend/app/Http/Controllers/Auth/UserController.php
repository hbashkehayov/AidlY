<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Ticket;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\DB;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = User::query();

        if ($request->has('role')) {
            $query->where('role', $request->role);
        }

        if ($request->has('is_active')) {
            $query->where('is_active', filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->has('search')) {
            $query->where(function ($q) use ($request) {
                $q->where('name', 'ILIKE', "%{$request->search}%")
                  ->orWhere('email', 'ILIKE', "%{$request->search}%");
            });
        }

        $users = $query->orderBy('created_at', 'desc')
            ->paginate($request->get('per_page', 20));

        return response()->json([
            'success' => true,
            'data' => $users->items(),
            'meta' => [
                'current_page' => $users->currentPage(),
                'per_page' => $users->perPage(),
                'total' => $users->total(),
                'last_page' => $users->lastPage(),
            ]
        ]);
    }

    public function show(int $id): JsonResponse
    {
        $user = User::find($id);

        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        return response()->json(['success' => true, 'data' => $user]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users',
            'password' => 'required|string|min:8',
            'role' => 'required|in:admin,supervisor,agent',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'password' => $request->password,
            'role' => $request->role,
            'is_active' => true,
        ]);

        return response()->json(['success' => true, 'data' => $user], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $user = User::find($id);

        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'name' => 'sometimes|string|max:255',
            'email' => 'sometimes|email|unique:users,email,' . $id,
            'role' => 'sometimes|in:admin,supervisor,agent',
            'is_active' => 'sometimes|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $user->update($request->only(['name', 'email', 'role', 'is_active']));

        return response()->json(['success' => true, 'data' => $user]);
    }

    public function destroy(int $id): JsonResponse
    {
        $user = User::find($id);

        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        // Don't allow deleting yourself
        $authUser = request()->attributes->get('auth_user');
        if ($authUser['id'] == $id) {
            return response()->json(['success' => false, 'message' => 'Cannot delete your own account'], 400);
        }

        $user->delete();

        return response()->json(['success' => true, 'message' => 'User deleted']);
    }

    public function assignable(): JsonResponse
    {
        $users = User::where('is_active', true)
            ->whereIn('role', ['admin', 'supervisor', 'agent'])
            ->select('id', 'name', 'email', 'role')
            ->orderBy('name')
            ->get();

        return response()->json(['success' => true, 'data' => $users]);
    }

    public function activate(int $id): JsonResponse
    {
        $user = User::find($id);
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        $user->update(['is_active' => true]);
        return response()->json(['success' => true, 'message' => 'User activated']);
    }

    public function deactivate(int $id): JsonResponse
    {
        $user = User::find($id);
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        $user->update(['is_active' => false]);
        return response()->json(['success' => true, 'message' => 'User deactivated']);
    }

    /**
     * Get ticket stats for all users (agents)
     */
    public function ticketStats(): JsonResponse
    {
        $users = User::whereIn('role', ['admin', 'supervisor', 'agent'])
            ->where('is_active', true)
            ->get();

        // Build stats keyed by user ID for frontend compatibility
        $stats = [];
        foreach ($users as $user) {
            $baseQuery = Ticket::where('assigned_agent_id', $user->id)
                ->where('is_deleted', false)
                ->where('is_archived', false);

            $total = (clone $baseQuery)->count();

            $open = (clone $baseQuery)
                ->whereIn('status', ['open', 'pending', 'on_hold'])
                ->count();

            $closed = (clone $baseQuery)
                ->whereIn('status', ['resolved', 'closed'])
                ->count();

            $stats[$user->id] = [
                'total' => $total,
                'open' => $open,
                'closed' => $closed,
            ];
        }

        return response()->json(['success' => true, 'data' => $stats]);
    }

    /**
     * Get ticket stats for a specific user
     */
    public function ticketStatsById(int $id): JsonResponse
    {
        $user = User::find($id);
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        $stats = [
            'user_id' => $user->id,
            'name' => $user->name,
            'total_assigned' => Ticket::where('assigned_agent_id', $user->id)->count(),
            'open_tickets' => Ticket::where('assigned_agent_id', $user->id)->where('status', 'open')->count(),
            'in_progress' => Ticket::where('assigned_agent_id', $user->id)->where('status', 'in_progress')->count(),
            'resolved' => Ticket::where('assigned_agent_id', $user->id)->where('status', 'resolved')->count(),
            'closed' => Ticket::where('assigned_agent_id', $user->id)->where('status', 'closed')->count(),
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    /**
     * Get agents (alias for users with agent/supervisor/admin roles)
     */
    public function agents(Request $request): JsonResponse
    {
        $query = User::whereIn('role', ['admin', 'supervisor', 'agent']);

        if ($request->has('is_active')) {
            $query->where('is_active', filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->has('search')) {
            $query->where(function ($q) use ($request) {
                $q->where('name', 'ILIKE', "%{$request->search}%")
                  ->orWhere('email', 'ILIKE', "%{$request->search}%");
            });
        }

        $users = $query->orderBy('name')->get();

        return response()->json(['success' => true, 'data' => $users]);
    }

    /**
     * Create a new agent
     */
    public function storeAgent(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users',
            'password' => 'required|string|min:8',
            'role' => 'required|in:admin,supervisor,agent',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'password' => $request->password,
            'role' => $request->role,
            'is_active' => true,
        ]);

        return response()->json(['success' => true, 'data' => $user], 201);
    }
}
