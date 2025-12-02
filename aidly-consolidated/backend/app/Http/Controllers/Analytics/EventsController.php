<?php

namespace App\Http\Controllers\Analytics;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class EventsController extends Controller
{
    public function track(Request $request): JsonResponse
    {
        $event = [
            'type' => $request->get('type', 'custom'),
            'name' => $request->get('name'),
            'data' => $request->get('data', []),
            'user_id' => $request->attributes->get('auth_user')['id'] ?? null,
            'timestamp' => now()->toIso8601String(),
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ];

        // Store event (in production, use database or analytics service)
        $events = Cache::get('tracked_events', []);
        $events[] = $event;
        Cache::put('tracked_events', array_slice($events, -1000), now()->addDay()); // Keep last 1000

        Log::info('Event tracked', $event);

        return response()->json(['success' => true, 'message' => 'Event tracked']);
    }

    public function trackBatch(Request $request): JsonResponse
    {
        $events = $request->get('events', []);
        $userId = $request->attributes->get('auth_user')['id'] ?? null;

        $storedEvents = Cache::get('tracked_events', []);

        foreach ($events as $event) {
            $storedEvents[] = [
                'type' => $event['type'] ?? 'custom',
                'name' => $event['name'] ?? null,
                'data' => $event['data'] ?? [],
                'user_id' => $userId,
                'timestamp' => $event['timestamp'] ?? now()->toIso8601String(),
            ];
        }

        Cache::put('tracked_events', array_slice($storedEvents, -1000), now()->addDay());

        return response()->json([
            'success' => true,
            'message' => count($events) . ' events tracked',
        ]);
    }

    public function types(): JsonResponse
    {
        $types = [
            ['id' => 'page_view', 'name' => 'Page View', 'description' => 'User viewed a page'],
            ['id' => 'ticket_created', 'name' => 'Ticket Created', 'description' => 'New ticket was created'],
            ['id' => 'ticket_resolved', 'name' => 'Ticket Resolved', 'description' => 'Ticket was resolved'],
            ['id' => 'comment_added', 'name' => 'Comment Added', 'description' => 'Comment was added to ticket'],
            ['id' => 'user_login', 'name' => 'User Login', 'description' => 'User logged in'],
            ['id' => 'search', 'name' => 'Search', 'description' => 'User performed a search'],
            ['id' => 'export', 'name' => 'Export', 'description' => 'User exported data'],
            ['id' => 'custom', 'name' => 'Custom', 'description' => 'Custom event'],
        ];

        return response()->json(['success' => true, 'data' => $types]);
    }

    public function statistics(Request $request): JsonResponse
    {
        $events = Cache::get('tracked_events', []);

        // Calculate statistics
        $byType = [];
        $byHour = [];

        foreach ($events as $event) {
            $type = $event['type'] ?? 'unknown';
            $byType[$type] = ($byType[$type] ?? 0) + 1;

            $hour = date('H', strtotime($event['timestamp'] ?? 'now'));
            $byHour[$hour] = ($byHour[$hour] ?? 0) + 1;
        }

        return response()->json([
            'success' => true,
            'data' => [
                'total_events' => count($events),
                'by_type' => $byType,
                'by_hour' => $byHour,
                'period' => [
                    'start' => $events[0]['timestamp'] ?? null,
                    'end' => $events[count($events) - 1]['timestamp'] ?? null,
                ],
            ],
        ]);
    }
}
