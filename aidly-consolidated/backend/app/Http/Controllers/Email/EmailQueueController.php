<?php

namespace App\Http\Controllers\Email;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class EmailQueueController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $queue = Cache::get('email_queue', []);

        // Filter and paginate
        $status = $request->get('status');
        if ($status) {
            $queue = array_filter($queue, fn($item) => ($item['status'] ?? '') === $status);
        }

        $perPage = $request->get('per_page', 20);
        $page = $request->get('page', 1);
        $total = count($queue);
        $items = array_slice($queue, ($page - 1) * $perPage, $perPage);

        return response()->json([
            'success' => true,
            'data' => array_values($items),
            'meta' => [
                'current_page' => (int) $page,
                'per_page' => (int) $perPage,
                'total' => $total,
                'last_page' => ceil($total / $perPage),
            ],
        ]);
    }

    public function stats(): JsonResponse
    {
        $queue = Cache::get('email_queue', []);

        $stats = [
            'total' => count($queue),
            'pending' => count(array_filter($queue, fn($i) => ($i['status'] ?? '') === 'pending')),
            'sent' => count(array_filter($queue, fn($i) => ($i['status'] ?? '') === 'sent')),
            'failed' => count(array_filter($queue, fn($i) => ($i['status'] ?? '') === 'failed')),
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    public function show(string $id): JsonResponse
    {
        $queue = Cache::get('email_queue', []);

        $item = $queue[$id] ?? null;
        if (!$item) {
            return response()->json(['success' => false, 'message' => 'Queue item not found'], 404);
        }

        return response()->json(['success' => true, 'data' => $item]);
    }

    public function retry(string $id): JsonResponse
    {
        $queue = Cache::get('email_queue', []);

        if (!isset($queue[$id])) {
            return response()->json(['success' => false, 'message' => 'Queue item not found'], 404);
        }

        $queue[$id]['status'] = 'pending';
        $queue[$id]['retry_count'] = ($queue[$id]['retry_count'] ?? 0) + 1;
        $queue[$id]['updated_at'] = now()->toIso8601String();

        Cache::put('email_queue', $queue, now()->addDay());

        return response()->json(['success' => true, 'message' => 'Retry scheduled', 'data' => $queue[$id]]);
    }
}
