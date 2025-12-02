<?php

namespace App\Http\Controllers\Analytics;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Cache;

class ReportsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        // Get reports from cache/storage (in production, use database)
        $reports = Cache::get('reports', []);

        return response()->json([
            'success' => true,
            'data' => array_values($reports),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'description' => 'nullable|string',
            'type' => 'required|string|in:ticket,agent,client,custom',
            'filters' => 'nullable|array',
            'columns' => 'nullable|array',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $authUser = $request->attributes->get('auth_user');

        $report = [
            'id' => (string) Str::uuid(),
            'name' => $request->name,
            'description' => $request->description,
            'type' => $request->type,
            'filters' => $request->filters ?? [],
            'columns' => $request->columns ?? [],
            'created_by' => $authUser['id'] ?? null,
            'created_at' => now()->toIso8601String(),
            'updated_at' => now()->toIso8601String(),
        ];

        $reports = Cache::get('reports', []);
        $reports[$report['id']] = $report;
        Cache::put('reports', $reports, now()->addYear());

        return response()->json(['success' => true, 'data' => $report], 201);
    }

    public function show(string $id): JsonResponse
    {
        $reports = Cache::get('reports', []);

        if (!isset($reports[$id])) {
            return response()->json(['success' => false, 'message' => 'Report not found'], 404);
        }

        return response()->json(['success' => true, 'data' => $reports[$id]]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $reports = Cache::get('reports', []);

        if (!isset($reports[$id])) {
            return response()->json(['success' => false, 'message' => 'Report not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'name' => 'sometimes|string|max:255',
            'description' => 'nullable|string',
            'filters' => 'nullable|array',
            'columns' => 'nullable|array',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $reports[$id] = array_merge($reports[$id], $request->only(['name', 'description', 'filters', 'columns']));
        $reports[$id]['updated_at'] = now()->toIso8601String();

        Cache::put('reports', $reports, now()->addYear());

        return response()->json(['success' => true, 'data' => $reports[$id]]);
    }

    public function destroy(string $id): JsonResponse
    {
        $reports = Cache::get('reports', []);

        if (!isset($reports[$id])) {
            return response()->json(['success' => false, 'message' => 'Report not found'], 404);
        }

        unset($reports[$id]);
        Cache::put('reports', $reports, now()->addYear());

        return response()->json(['success' => true, 'message' => 'Report deleted']);
    }

    public function execute(Request $request, string $id): JsonResponse
    {
        $reports = Cache::get('reports', []);

        if (!isset($reports[$id])) {
            return response()->json(['success' => false, 'message' => 'Report not found'], 404);
        }

        $report = $reports[$id];

        // Execute report based on type
        $data = $this->executeReport($report, $request->all());

        // Store execution
        $executionId = (string) Str::uuid();
        $executions = Cache::get("report_executions_{$id}", []);
        $executions[] = [
            'id' => $executionId,
            'executed_at' => now()->toIso8601String(),
            'parameters' => $request->all(),
            'row_count' => count($data),
        ];
        Cache::put("report_executions_{$id}", $executions, now()->addMonth());

        return response()->json([
            'success' => true,
            'data' => $data,
            'execution_id' => $executionId,
        ]);
    }

    public function schedule(Request $request, string $id): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'frequency' => 'required|in:daily,weekly,monthly',
            'recipients' => 'required|array',
            'recipients.*' => 'email',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $reports = Cache::get('reports', []);

        if (!isset($reports[$id])) {
            return response()->json(['success' => false, 'message' => 'Report not found'], 404);
        }

        $reports[$id]['schedule'] = [
            'frequency' => $request->frequency,
            'recipients' => $request->recipients,
            'next_run' => now()->addDay()->toIso8601String(),
        ];

        Cache::put('reports', $reports, now()->addYear());

        return response()->json(['success' => true, 'data' => $reports[$id]]);
    }

    public function executions(string $id): JsonResponse
    {
        $executions = Cache::get("report_executions_{$id}", []);

        return response()->json(['success' => true, 'data' => $executions]);
    }

    protected function executeReport(array $report, array $params): array
    {
        // Placeholder - in production, execute actual queries based on report type
        return [
            ['id' => 1, 'value' => 'Sample data 1'],
            ['id' => 2, 'value' => 'Sample data 2'],
        ];
    }
}
