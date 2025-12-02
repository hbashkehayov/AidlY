<?php

namespace App\Jobs;

use App\Models\Notification;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class SendNotificationJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $backoff = 60;

    public function __construct(
        protected Notification $notification
    ) {}

    public function handle(): void
    {
        $notification = $this->notification;

        // Get user email
        $user = $notification->notifiable;
        if (!$user || !$user->email) {
            return;
        }

        // Send email notification
        if (config('notifications.email.enabled', true)) {
            $this->sendEmailNotification($notification, $user);
        }

        // Send Slack notification
        if (config('notifications.slack.enabled', false)) {
            $this->sendSlackNotification($notification);
        }
    }

    protected function sendEmailNotification(Notification $notification, $user): void
    {
        try {
            Mail::raw($notification->message, function ($message) use ($notification, $user) {
                $message->to($user->email)
                    ->subject($notification->title);
            });
        } catch (\Exception $e) {
            Log::error('Failed to send email notification', [
                'notification_id' => $notification->id,
                'error' => $e->getMessage()
            ]);
        }
    }

    protected function sendSlackNotification(Notification $notification): void
    {
        $webhookUrl = config('notifications.slack.webhook_url');

        if (!$webhookUrl) {
            return;
        }

        try {
            Http::post($webhookUrl, [
                'text' => "*{$notification->title}*\n{$notification->message}",
                'channel' => config('notifications.slack.channel', '#support'),
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to send Slack notification', [
                'notification_id' => $notification->id,
                'error' => $e->getMessage()
            ]);
        }
    }
}
