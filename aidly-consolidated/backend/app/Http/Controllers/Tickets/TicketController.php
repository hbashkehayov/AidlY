<?php

namespace App\Http\Controllers\Tickets;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\TicketComment;
use App\Models\TicketHistory;
use App\Models\Attachment;
use App\Models\EmailAccount;
use App\Services\NotificationService;
use App\Services\EmailService;
use App\Services\FileUploadService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class TicketController extends Controller
{
    protected NotificationService $notificationService;
    protected EmailService $emailService;
    protected FileUploadService $fileUploadService;

    public function __construct(
        NotificationService $notificationService,
        EmailService $emailService,
        FileUploadService $fileUploadService
    ) {
        $this->notificationService = $notificationService;
        $this->emailService = $emailService;
        $this->fileUploadService = $fileUploadService;
    }

    public function index(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'status' => 'string|in:open,pending,on_hold,resolved,closed,cancelled',
            'exclude_status' => 'string|in:open,pending,on_hold,resolved,closed,cancelled',
            'priority' => 'string|in:low,medium,high,urgent',
            'assigned_agent_id' => 'string',
            'client_id' => 'string|uuid',
            'search' => 'string|max:255',
            'archived' => 'string|in:true,false',
            'unassigned' => 'string|in:true,false',
            'per_page' => 'integer|min:1|max:100',
            'sort' => 'string|in:default,created_at,updated_at,priority,status',
            'direction' => 'string|in:asc,desc',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        // Build query
        $query = $request->get('archived') === 'true'
            ? Ticket::where('is_deleted', false)->where('is_archived', true)
            : Ticket::active();

        $query->with(['category', 'attachments']);

        // Role-based visibility - agents can ONLY see their own tickets + unassigned
        $authUser = $request->attributes->get('auth_user');
        $isAdmin = $authUser['role'] === 'admin';
        $currentUserId = $authUser['id'];

        if (!$isAdmin) {
            // Non-admins can only see: assigned to them OR unassigned
            $query->where(function ($q) use ($currentUserId) {
                $q->where('assigned_agent_id', $currentUserId)
                  ->orWhereNull('assigned_agent_id');
            });
        }

        // Filters
        if ($request->has('status')) {
            $query->where('status', $request->status);
        }
        if ($request->has('exclude_status')) {
            $query->where('status', '!=', $request->exclude_status);
        }
        if ($request->has('priority')) {
            $query->where('priority', $request->priority);
        }
        if ($request->get('unassigned') === 'true') {
            $query->whereNull('assigned_agent_id');
        } elseif ($request->has('assigned_agent_id') && $request->assigned_agent_id !== 'unassigned') {
            // For non-admins, ignore requests to view other agents' tickets
            $requestedAgentId = $request->assigned_agent_id;
            if ($isAdmin || $requestedAgentId == $currentUserId) {
                $query->where('assigned_agent_id', $requestedAgentId);
            } else {
                // Non-admin trying to view another agent's tickets - show nothing
                $query->where('assigned_agent_id', $currentUserId);
            }
        }
        if ($request->has('client_id')) {
            $query->where('client_id', $request->client_id);
        }
        if ($request->has('search') && $request->search) {
            $search = $request->search;
            $query->where(fn($q) => $q->where('subject', 'ILIKE', "%{$search}%")
                ->orWhere('description', 'ILIKE', "%{$search}%")
                ->orWhere('ticket_number', 'ILIKE', "%{$search}%"));
        }

        // Sorting
        $sort = $request->get('sort', 'default');
        $direction = $request->get('direction', 'asc');

        if ($sort === 'priority') {
            $query->orderByRaw("CASE priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 ELSE 5 END");
        } elseif ($sort === 'status') {
            $query->orderByRaw("CASE status WHEN 'open' THEN 1 WHEN 'pending' THEN 2 WHEN 'on_hold' THEN 3 WHEN 'resolved' THEN 4 WHEN 'closed' THEN 5 ELSE 6 END");
        } elseif ($sort !== 'default') {
            $query->orderBy($sort, $direction);
        } else {
            // Default: tickets needing response first (FIFO with priority for awaiting response)
            $query->orderBy('needs_response', 'desc')->orderBy('created_at', 'asc');
        }

        $tickets = $query->paginate($request->get('per_page', 20));

        // Load related data
        $ticketsData = $tickets->items();
        $this->loadRelatedData($ticketsData);

        return response()->json([
            'success' => true,
            'data' => $ticketsData,
            'meta' => [
                'current_page' => $tickets->currentPage(),
                'per_page' => $tickets->perPage(),
                'total' => $tickets->total(),
                'last_page' => $tickets->lastPage(),
            ]
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'subject' => 'required|string|max:500',
            'description' => 'required|string',
            'client_id' => 'required|string|uuid|exists:clients,id',
            'priority' => 'string|in:low,medium,high,urgent',
            'source' => 'required|string|in:email,web_form,chat,phone,api,internal',
            'category_id' => 'nullable|string|uuid|exists:categories,id',
            'tags' => 'nullable|array',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            DB::beginTransaction();

            $ticket = Ticket::create([
                'subject' => $request->subject,
                'description' => $request->description,
                'description_html' => $request->description_html,
                'client_id' => $request->client_id,
                'priority' => $request->get('priority', Ticket::PRIORITY_MEDIUM),
                'source' => $request->source,
                'category_id' => $request->category_id,
                'tags' => $request->tags,
                'status' => Ticket::STATUS_OPEN,
            ]);

            $authUser = $request->attributes->get('auth_user');
            TicketHistory::create([
                'ticket_id' => $ticket->id,
                'user_id' => $authUser['id'] ?? null,
                'action' => 'created',
                'metadata' => ['source' => $request->source, 'ip' => $request->ip()]
            ]);

            DB::commit();

            $ticket->load(['category', 'client']);

            // Send notifications asynchronously
            try {
                $this->notificationService->notifyTicketCreated($ticket);
            } catch (\Exception $e) {
                Log::warning('Failed to send notification', ['error' => $e->getMessage()]);
            }

            return response()->json([
                'success' => true,
                'data' => $ticket,
                'message' => 'Ticket created successfully'
            ], 201);

        } catch (\Exception $e) {
            DB::rollback();
            Log::error('Ticket creation failed', ['error' => $e->getMessage()]);
            return response()->json([
                'success' => false,
                'message' => 'Failed to create ticket'
            ], 500);
        }
    }

    public function show(string $id): JsonResponse
    {
        $ticket = Ticket::active()
            ->with(['category', 'comments', 'comments.commentAttachments', 'history', 'attachments'])
            ->find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        $this->loadRelatedData([$ticket]);

        // Load user/client info for comments
        if ($ticket->comments) {
            $userIds = $ticket->comments->pluck('user_id')->filter()->unique();
            $clientIds = $ticket->comments->pluck('client_id')->filter()->unique();

            $users = DB::table('users')->whereIn('id', $userIds)->get()->keyBy('id');
            $clients = DB::table('clients')->whereIn('id', $clientIds)->get()->keyBy('id');

            foreach ($ticket->comments as $comment) {
                if ($comment->user_id && isset($users[$comment->user_id])) {
                    $comment->user = $users[$comment->user_id];
                }
                if ($comment->client_id && isset($clients[$comment->client_id])) {
                    $comment->client = $clients[$comment->client_id];
                }
            }
        }

        return response()->json(['success' => true, 'data' => $ticket]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $ticket = $request->has('is_archived') && $request->is_archived === false
            ? Ticket::where('is_deleted', false)->find($id)
            : Ticket::active()->find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'subject' => 'string|max:500',
            'description' => 'string',
            'status' => 'string|in:open,pending,on_hold,resolved,closed,cancelled',
            'priority' => 'string|in:low,medium,high,urgent',
            'assigned_agent_id' => 'nullable|exists:users,id',
            'category_id' => 'nullable|string|uuid|exists:categories,id',
            'tags' => 'array',
            'is_archived' => 'boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            DB::beginTransaction();

            $oldAgent = $ticket->assigned_agent_id;
            $agentChanged = $request->has('assigned_agent_id') && $oldAgent !== $request->assigned_agent_id;

            $ticket->update($request->only([
                'subject', 'description', 'status', 'priority',
                'assigned_agent_id', 'category_id', 'tags', 'is_archived'
            ]));

            // Log assignment change
            $agentToNotify = null;
            if ($agentChanged && $request->assigned_agent_id) {
                $authUser = $request->attributes->get('auth_user');
                TicketHistory::create([
                    'ticket_id' => $ticket->id,
                    'user_id' => $authUser['id'] ?? null,
                    'action' => 'assigned',
                    'old_value' => $oldAgent,
                    'new_value' => $request->assigned_agent_id,
                ]);

                $agentToNotify = \App\Models\User::find($request->assigned_agent_id);
            }

            DB::commit();

            // Notify assigned agent after commit (outside transaction)
            if ($agentToNotify) {
                try {
                    $authUser = $request->attributes->get('auth_user');
                    $this->notificationService->notifyTicketAssigned($ticket, $agentToNotify, $authUser['id'] ?? null);
                } catch (\Exception $e) {
                    Log::warning('Failed to send assignment notification', ['error' => $e->getMessage()]);
                }
            }

            return response()->json([
                'success' => true,
                'data' => $ticket->fresh(['category']),
                'message' => 'Ticket updated'
            ]);

        } catch (\Exception $e) {
            DB::rollback();
            return response()->json(['success' => false, 'message' => 'Update failed'], 500);
        }
    }

    public function destroy(string $id): JsonResponse
    {
        $ticket = Ticket::find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        $ticket->update(['is_archived' => true]);

        $authUser = request()->attributes->get('auth_user');
        TicketHistory::create([
            'ticket_id' => $ticket->id,
            'user_id' => $authUser['id'] ?? null,
            'action' => 'archived',
        ]);

        return response()->json(['success' => true, 'message' => 'Ticket archived']);
    }

    public function claim(Request $request, string $id): JsonResponse
    {
        $ticket = Ticket::active()->find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        $authUser = $request->attributes->get('auth_user');
        $oldAgent = $ticket->assigned_agent_id;

        try {
            DB::beginTransaction();

            $ticket->update(['assigned_agent_id' => $authUser['id']]);

            TicketHistory::create([
                'ticket_id' => $ticket->id,
                'user_id' => $authUser['id'],
                'action' => 'claimed',
                'old_value' => $oldAgent,
                'new_value' => $authUser['id'],
            ]);

            DB::commit();

            return response()->json([
                'success' => true,
                'data' => $ticket->fresh(['category', 'client']),
                'message' => 'Ticket claimed successfully'
            ]);

        } catch (\Exception $e) {
            DB::rollback();
            Log::error('Ticket claim failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'Failed to claim ticket'], 500);
        }
    }

    public function addComment(Request $request, string $id): JsonResponse
    {
        $ticket = Ticket::active()->find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        // Reject non-internal comments on closed tickets
        if (in_array($ticket->status, [Ticket::STATUS_CLOSED, Ticket::STATUS_CANCELLED]) && !$request->get('is_internal_note')) {
            return response()->json(['success' => false, 'message' => 'Ticket is closed'], 403);
        }

        $validator = Validator::make($request->all(), [
            'content' => 'required|string',
            'is_internal_note' => 'boolean',
            'attachments' => 'nullable|array',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            DB::beginTransaction();

            $authUser = $request->attributes->get('auth_user');

            $comment = TicketComment::create([
                'ticket_id' => $ticket->id,
                'user_id' => $authUser['id'] ?? null,
                'client_id' => $request->client_id,
                'content' => $request->content,
                'body_html' => $request->body_html,
                'is_internal_note' => $request->get('is_internal_note', false),
            ]);

            // Handle attachments with validation
            if ($request->has('attachments') && is_array($request->attachments)) {
                $maxAttachments = 10; // Limit number of attachments
                $attachmentCount = 0;

                foreach ($request->attachments as $attachment) {
                    if ($attachmentCount >= $maxAttachments) {
                        Log::warning('Max attachments exceeded', ['ticket_id' => $ticket->id]);
                        break;
                    }

                    // Validate attachment using FileUploadService
                    $validation = $this->fileUploadService->validateBase64Upload($attachment);

                    if (!$validation['valid']) {
                        Log::warning('Invalid attachment rejected', [
                            'ticket_id' => $ticket->id,
                            'filename' => $attachment['filename'] ?? 'unknown',
                            'error' => $validation['error'],
                        ]);
                        continue; // Skip invalid files but don't fail the whole request
                    }

                    $sanitized = $validation['sanitized'];

                    // Store file in private storage
                    $path = $this->fileUploadService->storeFile($sanitized, $ticket->id);

                    Attachment::create([
                        'ticket_id' => $ticket->id,
                        'comment_id' => $comment->id,
                        'uploaded_by_user_id' => $authUser['id'] ?? null,
                        'file_name' => $sanitized['original_filename'],
                        'storage_path' => $path,
                        'mime_type' => $sanitized['mime_type'],
                        'file_size' => $sanitized['size'],
                    ]);

                    $attachmentCount++;
                }
            }

            // Auto-update ticket status
            if (!$request->get('is_internal_note')) {
                $this->updateTicketStatusOnReply($ticket, $authUser['id'] ?? null, $request->client_id);
            }

            DB::commit();

            // Send email reply to client if this is an agent's non-internal comment
            if (!$request->get('is_internal_note') && isset($authUser['id']) && $ticket->client?->email) {
                try {
                    $emailAccount = EmailAccount::where('is_active', true)->where('is_default', true)->first();
                    if ($emailAccount) {
                        $comment->load('user');
                        $this->emailService->sendReply($ticket, $comment, $emailAccount);
                        Log::info('Email reply sent', ['ticket_id' => $ticket->id, 'comment_id' => $comment->id]);
                    }
                } catch (\Exception $e) {
                    Log::warning('Failed to send email reply', ['error' => $e->getMessage()]);
                }
            }

            // Send notification for new comment
            try {
                $author = isset($authUser['id']) ? \App\Models\User::find($authUser['id']) : null;
                $this->notificationService->notifyCommentAdded($ticket, $comment, $author);
            } catch (\Exception $e) {
                Log::warning('Failed to send comment notification', ['error' => $e->getMessage()]);
            }

            return response()->json([
                'success' => true,
                'data' => $comment,
                'message' => 'Comment added'
            ], 201);

        } catch (\Exception $e) {
            DB::rollback();
            Log::error('Comment creation failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'Failed to add comment'], 500);
        }
    }

    public function stats(): JsonResponse
    {
        $stats = [
            'total' => Ticket::active()->count(),
            'open' => Ticket::active()->whereIn('status', ['open', 'pending', 'on_hold'])->count(),
            'resolved_today' => Ticket::active()->where('status', 'resolved')->whereDate('resolved_at', today())->count(),
            'unassigned' => Ticket::active()->whereNull('assigned_agent_id')->count(),
            'by_priority' => [
                'urgent' => Ticket::active()->where('priority', 'urgent')->count(),
                'high' => Ticket::active()->where('priority', 'high')->count(),
                'medium' => Ticket::active()->where('priority', 'medium')->count(),
                'low' => Ticket::active()->where('priority', 'low')->count(),
            ],
            'by_status' => [
                'open' => Ticket::active()->where('status', 'open')->count(),
                'pending' => Ticket::active()->where('status', 'pending')->count(),
                'on_hold' => Ticket::active()->where('status', 'on_hold')->count(),
                'resolved' => Ticket::active()->where('status', 'resolved')->count(),
                'closed' => Ticket::active()->where('status', 'closed')->count(),
            ]
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    /**
     * Add a comment to a ticket via the public endpoint.
     * Requires a valid public_token for security.
     */
    public function addPublicComment(Request $request, string $id): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'token' => 'required|string|size:64',
            'content' => 'required|string|max:10000',
            'client_email' => 'required|email',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        // Find ticket and validate token
        $ticket = Ticket::active()->find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        // Validate the public token using constant-time comparison
        if (!hash_equals($ticket->public_token ?? '', $request->token)) {
            Log::warning('Invalid public token attempt', [
                'ticket_id' => $id,
                'ip' => $request->ip(),
            ]);
            return response()->json(['success' => false, 'message' => 'Invalid or expired token'], 403);
        }

        // Validate client email matches the ticket's client
        if (!$ticket->client || strtolower($ticket->client->email) !== strtolower($request->client_email)) {
            Log::warning('Email mismatch in public comment', [
                'ticket_id' => $id,
                'provided_email' => $request->client_email,
                'ip' => $request->ip(),
            ]);
            return response()->json(['success' => false, 'message' => 'Email does not match ticket'], 403);
        }

        // Reject comments on closed tickets
        if (in_array($ticket->status, [Ticket::STATUS_CLOSED, Ticket::STATUS_CANCELLED])) {
            return response()->json(['success' => false, 'message' => 'Ticket is closed'], 403);
        }

        try {
            DB::beginTransaction();

            $comment = TicketComment::create([
                'ticket_id' => $ticket->id,
                'client_id' => $ticket->client_id,
                'content' => strip_tags($request->content), // Strip HTML for public comments
                'is_internal_note' => false,
            ]);

            // Client replied - reopen if pending/resolved and mark as needs response
            if (in_array($ticket->status, [Ticket::STATUS_PENDING, Ticket::STATUS_RESOLVED, Ticket::STATUS_ON_HOLD])) {
                $ticket->update([
                    'status' => Ticket::STATUS_OPEN,
                    'needs_response' => true,
                ]);
            } else {
                // Even if status doesn't change, mark as needs response
                $ticket->update(['needs_response' => true]);
            }

            DB::commit();

            // Notify assigned agent about client reply
            if ($ticket->assigned_agent_id) {
                try {
                    $this->notificationService->notifyCommentAdded($ticket, $comment, $ticket->client);
                } catch (\Exception $e) {
                    Log::warning('Failed to send notification', ['error' => $e->getMessage()]);
                }
            }

            return response()->json([
                'success' => true,
                'message' => 'Comment added successfully'
            ], 201);

        } catch (\Exception $e) {
            DB::rollback();
            Log::error('Public comment creation failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'Failed to add comment'], 500);
        }
    }

    protected function loadRelatedData(array $tickets): void
    {
        $agentIds = collect($tickets)->pluck('assigned_agent_id')->filter()->unique();
        $clientIds = collect($tickets)->pluck('client_id')->filter()->unique();

        $agents = !$agentIds->isEmpty() ? DB::table('users')->whereIn('id', $agentIds)->get()->keyBy('id') : collect();
        $clients = !$clientIds->isEmpty() ? DB::table('clients')->whereIn('id', $clientIds)->get()->keyBy('id') : collect();

        foreach ($tickets as $ticket) {
            $ticket->assigned_agent = $ticket->assigned_agent_id && isset($agents[$ticket->assigned_agent_id])
                ? $agents[$ticket->assigned_agent_id] : null;
            $ticket->client = $ticket->client_id && isset($clients[$ticket->client_id])
                ? $clients[$ticket->client_id] : null;
        }
    }

    protected function updateTicketStatusOnReply(Ticket $ticket, ?int $userId, ?string $clientId): void
    {
        $oldStatus = $ticket->status;

        if ($userId) {
            // Agent replied - set to pending and mark as responded
            if (!in_array($ticket->status, [Ticket::STATUS_CLOSED, Ticket::STATUS_CANCELLED])) {
                $ticket->update([
                    'status' => Ticket::STATUS_PENDING,
                    'needs_response' => false,
                ]);
            }
        } elseif ($clientId) {
            // Client replied - reopen and mark as needs response
            if (in_array($ticket->status, [Ticket::STATUS_PENDING, Ticket::STATUS_RESOLVED, Ticket::STATUS_ON_HOLD])) {
                $ticket->update([
                    'status' => Ticket::STATUS_OPEN,
                    'needs_response' => true,
                ]);
            } else {
                // Even if status doesn't change, mark as needs response
                $ticket->update(['needs_response' => true]);
            }
        }
    }

    public function history(string $id): JsonResponse
    {
        $ticket = Ticket::active()->find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        $history = TicketHistory::where('ticket_id', $id)
            ->orderBy('created_at', 'desc')
            ->get();

        // Load user info for history entries
        $userIds = $history->pluck('user_id')->filter()->unique();
        $users = !$userIds->isEmpty() ? DB::table('users')->whereIn('id', $userIds)->get()->keyBy('id') : collect();

        $historyData = $history->map(function ($entry) use ($users) {
            $entry->user = $entry->user_id && isset($users[$entry->user_id])
                ? $users[$entry->user_id] : null;
            return $entry;
        });

        return response()->json(['success' => true, 'data' => $historyData]);
    }

    public function assign(Request $request, string $id): JsonResponse
    {
        $ticket = Ticket::active()->find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'agent_id' => 'required|exists:users,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $authUser = $request->attributes->get('auth_user');
        $oldAgent = $ticket->assigned_agent_id;

        try {
            DB::beginTransaction();

            $ticket->update(['assigned_agent_id' => $request->agent_id]);

            TicketHistory::create([
                'ticket_id' => $ticket->id,
                'user_id' => $authUser['id'] ?? null,
                'action' => 'assigned',
                'old_value' => $oldAgent,
                'new_value' => $request->agent_id,
            ]);

            $agentToNotify = \App\Models\User::find($request->agent_id);

            DB::commit();

            // Notify assigned agent after commit (outside transaction)
            if ($agentToNotify) {
                try {
                    $this->notificationService->notifyTicketAssigned($ticket, $agentToNotify, $authUser['id'] ?? null);
                } catch (\Exception $e) {
                    Log::warning('Failed to send assignment notification', ['error' => $e->getMessage()]);
                }
            }

            return response()->json([
                'success' => true,
                'data' => $ticket->fresh(['category', 'client']),
                'message' => 'Ticket assigned successfully'
            ]);

        } catch (\Exception $e) {
            DB::rollback();
            Log::error('Ticket assignment failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'Failed to assign ticket'], 500);
        }
    }

    public function markViewed(Request $request, string $id): JsonResponse
    {
        $ticket = Ticket::active()->find($id);

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Ticket not found'], 404);
        }

        $authUser = $request->attributes->get('auth_user');

        // Update last viewed timestamp for this user
        $viewedBy = $ticket->viewed_by ?? [];
        $viewedBy[$authUser['id']] = now()->toIso8601String();
        $ticket->update(['viewed_by' => $viewedBy]);

        return response()->json(['success' => true, 'message' => 'Ticket marked as viewed']);
    }
}
