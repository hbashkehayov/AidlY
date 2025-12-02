<?php

namespace App\Http\Controllers\Tickets;

use App\Http\Controllers\Controller;
use App\Models\TicketComment;
use App\Models\Ticket;
use App\Models\CommentRead;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;

class CommentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = TicketComment::query()->with(['user', 'client']);

        if ($request->has('ticket_id')) {
            $query->where('ticket_id', $request->ticket_id);
        }

        $comments = $query->orderBy('created_at', 'desc')
            ->paginate($request->get('per_page', 20));

        return response()->json([
            'success' => true,
            'data' => $comments->items(),
            'meta' => [
                'current_page' => $comments->currentPage(),
                'per_page' => $comments->perPage(),
                'total' => $comments->total(),
                'last_page' => $comments->lastPage(),
            ]
        ]);
    }

    public function show(string $id): JsonResponse
    {
        $comment = TicketComment::with(['user', 'client', 'attachments'])->findOrFail($id);
        return response()->json(['success' => true, 'data' => $comment]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'ticket_id' => 'required|uuid|exists:tickets,id',
            'content' => 'required|string',
            'is_internal_note' => 'boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $authUser = $request->attributes->get('auth_user');

        $comment = TicketComment::create([
            'ticket_id' => $request->ticket_id,
            'user_id' => $authUser['id'] ?? null,
            'content' => $request->content,
            'is_internal_note' => $request->get('is_internal_note', false),
        ]);

        return response()->json(['success' => true, 'data' => $comment], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $comment = TicketComment::findOrFail($id);

        $validator = Validator::make($request->all(), [
            'content' => 'sometimes|string',
            'is_internal_note' => 'sometimes|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $comment->update($request->only(['content', 'is_internal_note']));

        return response()->json(['success' => true, 'data' => $comment]);
    }

    public function destroy(string $id): JsonResponse
    {
        $comment = TicketComment::findOrFail($id);
        $comment->delete();

        return response()->json(['success' => true, 'message' => 'Comment deleted']);
    }

    public function ticketComments(string $ticketId): JsonResponse
    {
        $comments = TicketComment::with(['user', 'client', 'attachments'])
            ->where('ticket_id', $ticketId)
            ->orderBy('created_at', 'asc')
            ->get();

        return response()->json(['success' => true, 'data' => $comments]);
    }

    public function markRead(Request $request, string $id): JsonResponse
    {
        $comment = TicketComment::findOrFail($id);

        // For public endpoint, we track by client
        $clientId = $request->get('client_id');
        if ($clientId) {
            CommentRead::firstOrCreate([
                'comment_id' => $id,
                'client_id' => $clientId,
            ], ['read_at' => now()]);
        }

        return response()->json(['success' => true, 'message' => 'Comment marked as read']);
    }
}
