<?php

namespace App\Http\Controllers\Clients;

use App\Http\Controllers\Controller;
use App\Models\Client;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class ClientNoteController extends Controller
{
    public function index(string $clientId): JsonResponse
    {
        $client = Client::findOrFail($clientId);
        $notes = $client->notes ?? [];

        // Sort by pinned first, then by date
        usort($notes, function ($a, $b) {
            if (($a['is_pinned'] ?? false) !== ($b['is_pinned'] ?? false)) {
                return ($b['is_pinned'] ?? false) - ($a['is_pinned'] ?? false);
            }
            return strtotime($b['created_at'] ?? '0') - strtotime($a['created_at'] ?? '0');
        });

        return response()->json(['success' => true, 'data' => $notes]);
    }

    public function store(Request $request, string $clientId): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'note' => 'required|string|max:5000',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $client = Client::findOrFail($clientId);
        $authUser = $request->attributes->get('auth_user');

        $notes = $client->notes ?? [];
        $newNote = [
            'id' => (string) Str::uuid(),
            'note' => $request->note,
            'created_by' => $authUser['id'] ?? null,
            'created_by_name' => $authUser['name'] ?? 'System',
            'created_at' => now()->toIso8601String(),
            'updated_at' => now()->toIso8601String(),
            'is_pinned' => false,
        ];

        $notes[] = $newNote;
        $client->update(['notes' => $notes]);

        return response()->json(['success' => true, 'data' => $newNote], 201);
    }

    public function update(Request $request, string $clientId, string $noteId): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'note' => 'required|string|max:5000',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $client = Client::findOrFail($clientId);
        $notes = $client->notes ?? [];

        $noteIndex = array_search($noteId, array_column($notes, 'id'));
        if ($noteIndex === false) {
            return response()->json(['success' => false, 'message' => 'Note not found'], 404);
        }

        $notes[$noteIndex]['note'] = $request->note;
        $notes[$noteIndex]['updated_at'] = now()->toIso8601String();

        $client->update(['notes' => $notes]);

        return response()->json(['success' => true, 'data' => $notes[$noteIndex]]);
    }

    public function destroy(string $clientId, string $noteId): JsonResponse
    {
        $client = Client::findOrFail($clientId);
        $notes = $client->notes ?? [];

        $notes = array_filter($notes, fn($n) => ($n['id'] ?? '') !== $noteId);
        $client->update(['notes' => array_values($notes)]);

        return response()->json(['success' => true, 'message' => 'Note deleted']);
    }

    public function pin(string $clientId, string $noteId): JsonResponse
    {
        $client = Client::findOrFail($clientId);
        $notes = $client->notes ?? [];

        $noteIndex = array_search($noteId, array_column($notes, 'id'));
        if ($noteIndex === false) {
            return response()->json(['success' => false, 'message' => 'Note not found'], 404);
        }

        $notes[$noteIndex]['is_pinned'] = !($notes[$noteIndex]['is_pinned'] ?? false);
        $notes[$noteIndex]['updated_at'] = now()->toIso8601String();

        $client->update(['notes' => $notes]);

        return response()->json(['success' => true, 'data' => $notes[$noteIndex]]);
    }
}
