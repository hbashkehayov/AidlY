<?php

namespace App\Http\Controllers\Email;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class EmailTemplateController extends Controller
{
    public function index(): JsonResponse
    {
        $templates = Cache::get('email_templates', $this->getDefaultTemplates());

        return response()->json(['success' => true, 'data' => array_values($templates)]);
    }

    public function categories(): JsonResponse
    {
        $categories = [
            ['id' => 'ticket', 'name' => 'Ticket Notifications'],
            ['id' => 'client', 'name' => 'Client Communications'],
            ['id' => 'system', 'name' => 'System Notifications'],
            ['id' => 'marketing', 'name' => 'Marketing'],
        ];

        return response()->json(['success' => true, 'data' => $categories]);
    }

    public function createDefaults(): JsonResponse
    {
        $templates = $this->getDefaultTemplates();
        Cache::put('email_templates', $templates, now()->addYear());

        return response()->json(['success' => true, 'data' => array_values($templates)]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'subject' => 'required|string',
            'body_html' => 'required|string',
            'category' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $template = [
            'id' => (string) Str::uuid(),
            'name' => $request->name,
            'subject' => $request->subject,
            'body_html' => $request->body_html,
            'body_plain' => strip_tags($request->body_html),
            'category' => $request->category,
            'variables' => $this->extractVariables($request->body_html),
            'created_at' => now()->toIso8601String(),
            'updated_at' => now()->toIso8601String(),
        ];

        $templates = Cache::get('email_templates', []);
        $templates[$template['id']] = $template;
        Cache::put('email_templates', $templates, now()->addYear());

        return response()->json(['success' => true, 'data' => $template], 201);
    }

    public function show(string $id): JsonResponse
    {
        $templates = Cache::get('email_templates', []);

        if (!isset($templates[$id])) {
            return response()->json(['success' => false, 'message' => 'Template not found'], 404);
        }

        return response()->json(['success' => true, 'data' => $templates[$id]]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $templates = Cache::get('email_templates', []);

        if (!isset($templates[$id])) {
            return response()->json(['success' => false, 'message' => 'Template not found'], 404);
        }

        $templates[$id] = array_merge($templates[$id], $request->only([
            'name', 'subject', 'body_html', 'category'
        ]));
        $templates[$id]['body_plain'] = strip_tags($templates[$id]['body_html']);
        $templates[$id]['variables'] = $this->extractVariables($templates[$id]['body_html']);
        $templates[$id]['updated_at'] = now()->toIso8601String();

        Cache::put('email_templates', $templates, now()->addYear());

        return response()->json(['success' => true, 'data' => $templates[$id]]);
    }

    public function destroy(string $id): JsonResponse
    {
        $templates = Cache::get('email_templates', []);

        if (!isset($templates[$id])) {
            return response()->json(['success' => false, 'message' => 'Template not found'], 404);
        }

        unset($templates[$id]);
        Cache::put('email_templates', $templates, now()->addYear());

        return response()->json(['success' => true, 'message' => 'Template deleted']);
    }

    public function variables(string $id): JsonResponse
    {
        $templates = Cache::get('email_templates', []);

        if (!isset($templates[$id])) {
            return response()->json(['success' => false, 'message' => 'Template not found'], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $templates[$id]['variables'] ?? [],
        ]);
    }

    public function preview(Request $request, string $id): JsonResponse
    {
        $templates = Cache::get('email_templates', []);

        if (!isset($templates[$id])) {
            return response()->json(['success' => false, 'message' => 'Template not found'], 404);
        }

        $template = $templates[$id];
        $variables = $request->get('variables', []);

        $subject = $this->replaceVariables($template['subject'], $variables);
        $body = $this->replaceVariables($template['body_html'], $variables);

        return response()->json([
            'success' => true,
            'data' => [
                'subject' => $subject,
                'body_html' => $body,
            ],
        ]);
    }

    protected function extractVariables(string $content): array
    {
        preg_match_all('/\{\{(\w+)\}\}/', $content, $matches);
        return array_unique($matches[1] ?? []);
    }

    protected function replaceVariables(string $content, array $variables): string
    {
        foreach ($variables as $key => $value) {
            $content = str_replace('{{' . $key . '}}', $value, $content);
        }
        return $content;
    }

    protected function getDefaultTemplates(): array
    {
        return [
            'ticket_created' => [
                'id' => 'ticket_created',
                'name' => 'Ticket Created',
                'subject' => 'Your support request #{{ticket_number}} has been received',
                'body_html' => '<p>Hello {{client_name}},</p><p>We have received your support request.</p><p><strong>Ticket Number:</strong> {{ticket_number}}<br><strong>Subject:</strong> {{subject}}</p><p>Our team will respond shortly.</p>',
                'category' => 'ticket',
                'variables' => ['client_name', 'ticket_number', 'subject'],
                'created_at' => now()->toIso8601String(),
                'updated_at' => now()->toIso8601String(),
            ],
            'ticket_resolved' => [
                'id' => 'ticket_resolved',
                'name' => 'Ticket Resolved',
                'subject' => 'Your support request #{{ticket_number}} has been resolved',
                'body_html' => '<p>Hello {{client_name}},</p><p>Your support request has been resolved.</p><p><strong>Ticket Number:</strong> {{ticket_number}}</p><p>If you need further assistance, please reply to this email.</p>',
                'category' => 'ticket',
                'variables' => ['client_name', 'ticket_number'],
                'created_at' => now()->toIso8601String(),
                'updated_at' => now()->toIso8601String(),
            ],
        ];
    }
}
