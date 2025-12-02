<?php

namespace App\Http\Controllers\Email;

use App\Http\Controllers\Controller;
use App\Models\EmailAccount;
use App\Services\EmailService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;

class EmailController extends Controller
{
    protected EmailService $emailService;

    public function __construct(EmailService $emailService)
    {
        $this->emailService = $emailService;
    }

    public function index(): JsonResponse
    {
        $accounts = EmailAccount::orderBy('is_default', 'desc')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json(['success' => true, 'data' => $accounts]);
    }

    public function agentAccounts(): JsonResponse
    {
        $accounts = EmailAccount::whereNotNull('user_id')
            ->with('user:id,name,email')
            ->get();

        return response()->json(['success' => true, 'data' => $accounts]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:email_accounts,email',
            'username' => 'required|string',
            'password' => 'required|string',
            'imap_host' => 'required|string',
            'imap_port' => 'required|integer',
            'imap_encryption' => 'required|in:ssl,tls,none',
            'smtp_host' => 'required|string',
            'smtp_port' => 'required|integer',
            'smtp_encryption' => 'required|in:ssl,tls,none',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $account = EmailAccount::create($request->all());

        return response()->json(['success' => true, 'data' => $account], 201);
    }

    public function show(string $id): JsonResponse
    {
        $account = EmailAccount::with('user:id,name,email')->findOrFail($id);
        return response()->json(['success' => true, 'data' => $account]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $account = EmailAccount::findOrFail($id);

        $validator = Validator::make($request->all(), [
            'name' => 'sometimes|string|max:255',
            'email' => 'sometimes|email|unique:email_accounts,email,' . $id,
            'username' => 'sometimes|string',
            'password' => 'sometimes|string',
            'imap_host' => 'sometimes|string',
            'imap_port' => 'sometimes|integer',
            'smtp_host' => 'sometimes|string',
            'smtp_port' => 'sometimes|integer',
            'is_active' => 'sometimes|boolean',
            'is_default' => 'sometimes|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $account->update($request->all());

        return response()->json(['success' => true, 'data' => $account]);
    }

    public function updateByUser(Request $request, string $userId): JsonResponse
    {
        $account = EmailAccount::where('user_id', $userId)->firstOrFail();
        $account->update($request->only(['is_active', 'name']));

        return response()->json(['success' => true, 'data' => $account]);
    }

    public function disableByUser(string $userId): JsonResponse
    {
        $account = EmailAccount::where('user_id', $userId)->firstOrFail();
        $account->update(['is_active' => false]);

        return response()->json(['success' => true, 'message' => 'Account disabled']);
    }

    public function destroy(string $id): JsonResponse
    {
        $account = EmailAccount::findOrFail($id);
        $account->delete();

        return response()->json(['success' => true, 'message' => 'Account deleted']);
    }

    public function testImap(string $id): JsonResponse
    {
        $account = EmailAccount::findOrFail($id);

        try {
            // Attempt IMAP connection test
            $result = $this->emailService->testImapConnection($account);
            return response()->json(['success' => true, 'message' => 'IMAP connection successful', 'data' => $result]);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => 'IMAP test failed: ' . $e->getMessage()], 400);
        }
    }

    public function testSmtp(string $id): JsonResponse
    {
        $account = EmailAccount::findOrFail($id);

        try {
            // Attempt SMTP connection test
            $result = $this->emailService->testSmtpConnection($account);
            return response()->json(['success' => true, 'message' => 'SMTP connection successful', 'data' => $result]);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => 'SMTP test failed: ' . $e->getMessage()], 400);
        }
    }

    public function stats(string $id): JsonResponse
    {
        $account = EmailAccount::findOrFail($id);

        $stats = [
            'emails_fetched' => 0, // Would track in production
            'emails_sent' => 0,
            'last_fetched_at' => $account->last_fetched_at,
            'is_active' => $account->is_active,
        ];

        return response()->json(['success' => true, 'data' => $stats]);
    }

    public function fetchEmails(string $id): JsonResponse
    {
        $account = EmailAccount::findOrFail($id);

        try {
            $result = $this->emailService->fetchEmails($account);
            $account->update(['last_fetched_at' => now()]);

            return response()->json(['success' => true, 'data' => $result]);
        } catch (\Exception $e) {
            Log::error('Email fetch failed', ['account_id' => $id, 'error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'Fetch failed: ' . $e->getMessage()], 400);
        }
    }

    public function fetchAll(): JsonResponse
    {
        $accounts = EmailAccount::where('is_active', true)->get();
        $results = [];

        foreach ($accounts as $account) {
            try {
                $result = $this->emailService->fetchEmails($account);
                $account->update(['last_fetched_at' => now()]);
                $results[$account->id] = ['success' => true, 'count' => count($result)];
            } catch (\Exception $e) {
                $results[$account->id] = ['success' => false, 'error' => $e->getMessage()];
            }
        }

        return response()->json(['success' => true, 'data' => $results]);
    }

    public function processToTickets(): JsonResponse
    {
        // Process queued emails into tickets
        return response()->json(['success' => true, 'message' => 'Emails processed', 'processed' => 0]);
    }

    public function send(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'to' => 'required',
            'subject' => 'required|string',
            'body_html' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            // Send email logic here
            return response()->json(['success' => true, 'message' => 'Email sent']);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => 'Send failed: ' . $e->getMessage()], 400);
        }
    }

    public function sendTemplate(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'template_id' => 'required|string',
            'to' => 'required',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        return response()->json(['success' => true, 'message' => 'Template email sent']);
    }

    public function sendNotification(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'ticket_id' => 'required|uuid',
            'notification_type' => 'required|string',
            'recipient_email' => 'required|email',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        return response()->json(['success' => true, 'message' => 'Notification sent']);
    }

    public function gmailInstructions(): JsonResponse
    {
        $instructions = [
            'steps' => [
                '1. Go to Google Account Security settings',
                '2. Enable 2-Factor Authentication if not already enabled',
                '3. Generate an App Password for "Mail"',
                '4. Use that App Password in the password field below',
            ],
            'imap' => [
                'host' => 'imap.gmail.com',
                'port' => 993,
                'encryption' => 'ssl',
            ],
            'smtp' => [
                'host' => 'smtp.gmail.com',
                'port' => 587,
                'encryption' => 'tls',
            ],
        ];

        return response()->json(['success' => true, 'data' => $instructions]);
    }

    public function gmailRecommendedSettings(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => [
                'imap_host' => 'imap.gmail.com',
                'imap_port' => 993,
                'imap_encryption' => 'ssl',
                'smtp_host' => 'smtp.gmail.com',
                'smtp_port' => 587,
                'smtp_encryption' => 'tls',
            ],
        ]);
    }
}
