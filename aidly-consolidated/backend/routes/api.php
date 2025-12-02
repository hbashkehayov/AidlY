<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Auth\AuthController;
use App\Http\Controllers\Auth\UserController;
use App\Http\Controllers\Tickets\TicketController;
use App\Http\Controllers\Tickets\CategoryController;
use App\Http\Controllers\Tickets\AttachmentController;
use App\Http\Controllers\Tickets\CommentController;
use App\Http\Controllers\Clients\ClientController;
use App\Http\Controllers\Clients\ClientNoteController;
use App\Http\Controllers\Notifications\NotificationController;
use App\Http\Controllers\Analytics\AnalyticsController;
use App\Http\Controllers\Analytics\ReportsController;
use App\Http\Controllers\Analytics\ExportsController;
use App\Http\Controllers\Analytics\EventsController;
use App\Http\Controllers\Analytics\RealtimeController;
use App\Http\Controllers\Analytics\MetricsController;
use App\Http\Controllers\Email\EmailController;
use App\Http\Controllers\Email\EmailTemplateController;
use App\Http\Controllers\Email\EmailQueueController;
use App\Http\Controllers\AI\AiController;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

// Health check (no rate limit)
Route::get('/health', fn() => response()->json(['status' => 'ok', 'timestamp' => now()]));

// Public auth routes - strict rate limiting to prevent brute force
Route::prefix('v1')->middleware('throttle:auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/refresh', [AuthController::class, 'refresh']);
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/reset-password', [AuthController::class, 'resetPassword']);
});

// Protected routes - standard API rate limiting
Route::prefix('v1')->middleware(['jwt.auth', 'throttle:api'])->group(function () {

    // Auth
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::put('/update-profile', [AuthController::class, 'updateProfile']);
    Route::post('/change-password', [AuthController::class, 'changePassword']);

    // Users (admin only for most)
    Route::get('/users', [UserController::class, 'index']);
    Route::get('/users/assignable', [UserController::class, 'assignable']);
    Route::get('/users/{id}', [UserController::class, 'show']);
    Route::middleware('admin')->group(function () {
        Route::post('/users', [UserController::class, 'store']);
        Route::put('/users/{id}', [UserController::class, 'update']);
        Route::delete('/users/{id}', [UserController::class, 'destroy']);
        Route::post('/users/{id}/activate', [UserController::class, 'activate']);
        Route::post('/users/{id}/deactivate', [UserController::class, 'deactivate']);
    });

    // Tickets
    Route::get('/tickets', [TicketController::class, 'index']);
    Route::post('/tickets', [TicketController::class, 'store']);
    Route::get('/tickets/stats', [TicketController::class, 'stats']);
    Route::get('/tickets/{id}', [TicketController::class, 'show']);
    Route::put('/tickets/{id}', [TicketController::class, 'update']);
    Route::delete('/tickets/{id}', [TicketController::class, 'destroy']);
    Route::post('/tickets/{id}/comments', [TicketController::class, 'addComment']);
    Route::post('/tickets/{id}/claim', [TicketController::class, 'claim']);
    Route::get('/tickets/{id}/history', [TicketController::class, 'history']);
    Route::post('/tickets/{id}/assign', [TicketController::class, 'assign']);
    Route::post('/tickets/{id}/mark-viewed', [TicketController::class, 'markViewed']);
    Route::get('/tickets/{id}/attachments', [AttachmentController::class, 'ticketAttachments']);
    Route::get('/tickets/{id}/comments', [CommentController::class, 'ticketComments']);

    // Attachments
    Route::get('/attachments/{id}/download', [AttachmentController::class, 'download']);

    // Comments
    Route::get('/comments', [CommentController::class, 'index']);
    Route::get('/comments/{id}', [CommentController::class, 'show']);
    Route::post('/comments', [CommentController::class, 'store']);
    Route::put('/comments/{id}', [CommentController::class, 'update']);
    Route::delete('/comments/{id}', [CommentController::class, 'destroy']);

    // Categories
    Route::get('/categories', [CategoryController::class, 'index']);
    Route::get('/categories/tree', [CategoryController::class, 'tree']);
    Route::get('/categories/{id}', [CategoryController::class, 'show']);
    Route::middleware('admin')->group(function () {
        Route::post('/categories', [CategoryController::class, 'store']);
        Route::put('/categories/{id}', [CategoryController::class, 'update']);
        Route::delete('/categories/{id}', [CategoryController::class, 'destroy']);
    });

    // Clients
    Route::get('/clients', [ClientController::class, 'index']);
    Route::post('/clients', [ClientController::class, 'store']);
    Route::get('/clients/{id}', [ClientController::class, 'show']);
    Route::put('/clients/{id}', [ClientController::class, 'update']);
    Route::delete('/clients/{id}', [ClientController::class, 'destroy']);
    Route::get('/clients/{id}/tickets', [ClientController::class, 'tickets']);
    Route::post('/clients/merge', [ClientController::class, 'merge'])->middleware('admin');

    // Client Notes
    Route::get('/clients/{clientId}/notes', [ClientNoteController::class, 'index']);
    Route::post('/clients/{clientId}/notes', [ClientNoteController::class, 'store']);
    Route::put('/clients/{clientId}/notes/{noteId}', [ClientNoteController::class, 'update']);
    Route::delete('/clients/{clientId}/notes/{noteId}', [ClientNoteController::class, 'destroy']);
    Route::post('/clients/{clientId}/notes/{noteId}/pin', [ClientNoteController::class, 'pin']);

    // Notifications
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/stats', [NotificationController::class, 'stats']);
    Route::get('/notifications/unread', [NotificationController::class, 'unread']);
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
    Route::post('/notifications/{id}/unread', [NotificationController::class, 'markAsUnread']);
    Route::post('/notifications/mark-read', [NotificationController::class, 'markMultipleAsRead']);
    Route::post('/notifications/mark-all-read', [NotificationController::class, 'markAllAsRead']);
    Route::delete('/notifications/{id}', [NotificationController::class, 'destroy']);

    // Analytics Dashboard
    Route::prefix('/dashboard')->group(function () {
        Route::get('/stats', [AnalyticsController::class, 'dashboardStats']);
        Route::get('/trends', [AnalyticsController::class, 'trends']);
        Route::get('/activity', [AnalyticsController::class, 'activity']);
        Route::get('/agent-performance', [AnalyticsController::class, 'agentPerformance']);
        Route::get('/agent-queue', [AnalyticsController::class, 'agentQueue']);
        Route::get('/agent-stats', [AnalyticsController::class, 'agentStats']);
        Route::get('/agent-activity', [AnalyticsController::class, 'agentActivity']);
        Route::get('/agent-productivity', [AnalyticsController::class, 'agentProductivity']);
        Route::get('/agent-replies', [AnalyticsController::class, 'agentReplies']);
        Route::get('/sla-compliance', [AnalyticsController::class, 'slaCompliance']);
    });

    // Reports
    Route::get('/reports', [ReportsController::class, 'index']);
    Route::post('/reports', [ReportsController::class, 'store']);
    Route::get('/reports/{id}', [ReportsController::class, 'show']);
    Route::put('/reports/{id}', [ReportsController::class, 'update']);
    Route::delete('/reports/{id}', [ReportsController::class, 'destroy']);
    Route::post('/reports/{id}/execute', [ReportsController::class, 'execute']);
    Route::post('/reports/{id}/schedule', [ReportsController::class, 'schedule']);
    Route::get('/reports/{id}/executions', [ReportsController::class, 'executions']);

    // Exports
    Route::post('/exports/reports', [ExportsController::class, 'exportReports']);
    Route::post('/exports/tickets', [ExportsController::class, 'exportTickets']);
    Route::post('/exports/agents', [ExportsController::class, 'exportAgents']);
    Route::post('/exports/custom', [ExportsController::class, 'exportCustom']);
    Route::get('/exports/{id}/status', [ExportsController::class, 'status']);
    Route::get('/exports/{id}/download', [ExportsController::class, 'download']);

    // Events
    Route::post('/events', [EventsController::class, 'track']);
    Route::post('/events/batch', [EventsController::class, 'trackBatch']);
    Route::get('/events/types', [EventsController::class, 'types']);
    Route::get('/events/statistics', [EventsController::class, 'statistics']);

    // Realtime
    Route::get('/realtime/current-stats', [RealtimeController::class, 'currentStats']);
    Route::get('/realtime/active-agents', [RealtimeController::class, 'activeAgents']);
    Route::get('/realtime/queue-status', [RealtimeController::class, 'queueStatus']);

    // Metrics
    Route::get('/metrics/ticket-metrics', [MetricsController::class, 'ticketMetrics']);
    Route::get('/metrics/agent-metrics', [MetricsController::class, 'agentMetrics']);
    Route::get('/metrics/client-metrics', [MetricsController::class, 'clientMetrics']);

    // Stats (aliases for frontend compatibility)
    Route::get('/stats/notification-counts', [NotificationController::class, 'counts']);
    Route::get('/stats/users/tickets', [UserController::class, 'ticketStats']);
    Route::get('/stats/users/{id}/tickets', [UserController::class, 'ticketStatsById']);

    // Agents (alias for team management)
    Route::get('/agents', [UserController::class, 'agents']);
    Route::post('/agents', [UserController::class, 'storeAgent'])->middleware('admin');

    // AI Integration - separate rate limit for expensive AI operations
    Route::prefix('/ai')->middleware('throttle:ai')->group(function () {
        Route::post('/summarize', [AiController::class, 'summarize']);
        Route::post('/categorize', [AiController::class, 'categorize']);
        Route::post('/prioritize', [AiController::class, 'prioritize']);
        Route::post('/suggest-response', [AiController::class, 'suggestResponse']);
        Route::post('/analyze-sentiment', [AiController::class, 'analyzeSentiment']);
        Route::post('/auto-write', [AiController::class, 'autoWrite']);
    });

    // Email Service
    Route::prefix('/email')->group(function () {
        // Email Accounts
        Route::get('/accounts', [EmailController::class, 'index']);
        Route::get('/accounts/agents', [EmailController::class, 'agentAccounts']);
        Route::post('/accounts', [EmailController::class, 'store']);
        Route::get('/accounts/{id}', [EmailController::class, 'show']);
        Route::put('/accounts/{id}', [EmailController::class, 'update']);
        Route::put('/accounts/user/{userId}', [EmailController::class, 'updateByUser']);
        Route::put('/accounts/user/{userId}/disable', [EmailController::class, 'disableByUser']);
        Route::delete('/accounts/{id}', [EmailController::class, 'destroy']);
        Route::post('/accounts/{id}/test-imap', [EmailController::class, 'testImap']);
        Route::post('/accounts/{id}/test-smtp', [EmailController::class, 'testSmtp']);
        Route::get('/accounts/{id}/stats', [EmailController::class, 'stats']);
        Route::post('/accounts/{id}/fetch', [EmailController::class, 'fetchEmails']);

        // Email Templates
        Route::get('/templates', [EmailTemplateController::class, 'index']);
        Route::get('/templates/categories', [EmailTemplateController::class, 'categories']);
        Route::post('/templates/create-defaults', [EmailTemplateController::class, 'createDefaults']);
        Route::post('/templates', [EmailTemplateController::class, 'store']);
        Route::get('/templates/{id}', [EmailTemplateController::class, 'show']);
        Route::put('/templates/{id}', [EmailTemplateController::class, 'update']);
        Route::delete('/templates/{id}', [EmailTemplateController::class, 'destroy']);
        Route::get('/templates/{id}/variables', [EmailTemplateController::class, 'variables']);
        Route::post('/templates/{id}/preview', [EmailTemplateController::class, 'preview']);

        // Email Queue
        Route::get('/queue', [EmailQueueController::class, 'index']);
        Route::get('/queue/stats', [EmailQueueController::class, 'stats']);
        Route::get('/queue/{id}', [EmailQueueController::class, 'show']);
        Route::post('/queue/{id}/retry', [EmailQueueController::class, 'retry']);

        // Email Actions
        Route::post('/fetch', [EmailController::class, 'fetchAll']);
        Route::post('/process', [EmailController::class, 'processToTickets']);
        Route::post('/send', [EmailController::class, 'send']);
        Route::post('/send-template', [EmailController::class, 'sendTemplate']);
        Route::post('/send-notification', [EmailController::class, 'sendNotification']);

        // Gmail Integration
        Route::get('/gmail/instructions', [EmailController::class, 'gmailInstructions']);
        Route::get('/gmail/recommended-settings', [EmailController::class, 'gmailRecommendedSettings']);
    });

    // Webhooks
    Route::post('/webhooks/ticket-assigned', [NotificationController::class, 'ticketAssignedWebhook']);

    // Stats - additional
    Route::get('/stats/recent', [AnalyticsController::class, 'recentStats']);
});

// Public ticket endpoints - requires ticket token for security
// Rate limited to prevent abuse
Route::prefix('v1/public')->middleware('throttle:public')->group(function () {
    Route::post('/tickets/{id}/comments', [TicketController::class, 'addPublicComment']);
    Route::get('/tickets/{id}/attachments', [AttachmentController::class, 'publicTicketAttachments']);
    Route::get('/attachments/{id}/download', [AttachmentController::class, 'publicDownload']);
    Route::post('/comments/{id}/read', [CommentController::class, 'markRead']);
});
