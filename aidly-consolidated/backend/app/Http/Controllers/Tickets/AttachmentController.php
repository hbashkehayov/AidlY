<?php

namespace App\Http\Controllers\Tickets;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\Ticket;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttachmentController extends Controller
{
    public function ticketAttachments(string $ticketId): JsonResponse
    {
        $ticket = Ticket::findOrFail($ticketId);

        $attachments = Attachment::where('ticket_id', $ticketId)
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(fn($a) => [
                'id' => $a->id,
                'file_name' => $a->file_name,
                'mime_type' => $a->mime_type,
                'file_size' => $a->file_size,
                'comment_id' => $a->comment_id,
                'uploaded_by_user_id' => $a->uploaded_by_user_id,
                'created_at' => $a->created_at,
            ]);

        return response()->json(['success' => true, 'data' => $attachments]);
    }

    public function download(string $id): StreamedResponse|JsonResponse
    {
        $attachment = Attachment::findOrFail($id);

        if (!Storage::disk('local')->exists($attachment->storage_path)) {
            return response()->json(['success' => false, 'message' => 'File not found'], 404);
        }

        return Storage::disk('local')->download(
            $attachment->storage_path,
            $attachment->file_name,
            ['Content-Type' => $attachment->mime_type]
        );
    }

    public function publicTicketAttachments(Request $request, string $ticketId): JsonResponse
    {
        $token = $request->query('token');
        if (!$token) {
            return response()->json(['success' => false, 'message' => 'Token required'], 401);
        }

        $ticket = Ticket::where('id', $ticketId)
            ->where('public_token', $token)
            ->first();

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Invalid token'], 403);
        }

        $attachments = Attachment::where('ticket_id', $ticketId)
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(fn($a) => [
                'id' => $a->id,
                'file_name' => $a->file_name,
                'mime_type' => $a->mime_type,
                'file_size' => $a->file_size,
                'created_at' => $a->created_at,
            ]);

        return response()->json(['success' => true, 'data' => $attachments]);
    }

    public function publicDownload(Request $request, string $id): StreamedResponse|JsonResponse
    {
        $token = $request->query('token');
        if (!$token) {
            return response()->json(['success' => false, 'message' => 'Token required'], 401);
        }

        $attachment = Attachment::findOrFail($id);
        $ticket = Ticket::where('id', $attachment->ticket_id)
            ->where('public_token', $token)
            ->first();

        if (!$ticket) {
            return response()->json(['success' => false, 'message' => 'Invalid token'], 403);
        }

        if (!Storage::disk('local')->exists($attachment->storage_path)) {
            return response()->json(['success' => false, 'message' => 'File not found'], 404);
        }

        return Storage::disk('local')->download(
            $attachment->storage_path,
            $attachment->file_name,
            ['Content-Type' => $attachment->mime_type]
        );
    }
}
