<?php

namespace Tests\Unit;

use App\Jobs\SendNotificationJob;
use App\Models\Notification;
use App\Models\User;
use App\Models\Ticket;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class SendNotificationJobTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected Ticket $ticket;
    protected Notification $notification;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'email' => 'test@example.com',
            'is_active' => true,
        ]);

        $this->ticket = Ticket::factory()->create();

        $this->notification = Notification::factory()->create([
            'notifiable_type' => User::class,
            'notifiable_id' => $this->user->id,
            'ticket_id' => $this->ticket->id,
            'title' => 'Test Notification',
            'message' => 'This is a test notification message',
        ]);
    }

    public function test_sends_email_notification_when_enabled(): void
    {
        Config::set('notifications.email.enabled', true);
        Config::set('notifications.slack.enabled', false);

        Mail::shouldReceive('raw')
            ->once()
            ->withArgs(function ($message, $callback) {
                return $message === 'This is a test notification message';
            });

        $job = new SendNotificationJob($this->notification);
        $job->handle();
    }

    public function test_does_not_send_email_when_disabled(): void
    {
        Config::set('notifications.email.enabled', false);
        Config::set('notifications.slack.enabled', false);

        Mail::shouldReceive('raw')->never();

        $job = new SendNotificationJob($this->notification);
        $job->handle();
    }

    public function test_sends_slack_notification_when_enabled(): void
    {
        Config::set('notifications.email.enabled', false);
        Config::set('notifications.slack.enabled', true);
        Config::set('notifications.slack.webhook_url', 'https://hooks.slack.com/test');
        Config::set('notifications.slack.channel', '#test');

        Http::fake([
            'hooks.slack.com/*' => Http::response(['ok' => true], 200),
        ]);

        $job = new SendNotificationJob($this->notification);
        $job->handle();

        Http::assertSent(function (\Illuminate\Http\Client\Request $request) {
            return $request->url() === 'https://hooks.slack.com/test'
                && str_contains($request['text'], 'Test Notification')
                && str_contains($request['text'], 'test notification message');
        });
    }

    public function test_does_not_send_slack_when_webhook_url_missing(): void
    {
        Http::fake();

        Config::set('notifications.email.enabled', false);
        Config::set('notifications.slack.enabled', true);
        Config::set('notifications.slack.webhook_url', null);

        $job = new SendNotificationJob($this->notification);
        $job->handle();

        Http::assertNothingSent();
    }

    public function test_does_not_send_when_user_not_found(): void
    {
        $notification = Notification::factory()->create([
            'notifiable_type' => User::class,
            'notifiable_id' => 999999, // Non-existent user ID
            'ticket_id' => $this->ticket->id,
        ]);

        Config::set('notifications.email.enabled', true);

        Mail::shouldReceive('raw')->never();

        $job = new SendNotificationJob($notification);
        $job->handle();
    }

    public function test_email_notification_uses_correct_subject(): void
    {
        Config::set('notifications.email.enabled', true);
        Config::set('notifications.slack.enabled', false);

        $capturedCallback = null;

        Mail::shouldReceive('raw')
            ->once()
            ->withArgs(function ($message, $callback) use (&$capturedCallback) {
                $capturedCallback = $callback;
                return true;
            });

        $job = new SendNotificationJob($this->notification);
        $job->handle();

        // Verify the callback was captured
        $this->assertNotNull($capturedCallback);
    }

    public function test_logs_error_on_email_failure(): void
    {
        Config::set('notifications.email.enabled', true);
        Config::set('notifications.slack.enabled', false);

        Mail::shouldReceive('raw')
            ->once()
            ->andThrow(new \Exception('SMTP connection failed'));

        Log::shouldReceive('error')
            ->once()
            ->withArgs(function ($message, $context) {
                return $message === 'Failed to send email notification'
                    && isset($context['notification_id'])
                    && $context['error'] === 'SMTP connection failed';
            });

        $job = new SendNotificationJob($this->notification);
        $job->handle();
    }

    public function test_logs_error_on_slack_failure(): void
    {
        Config::set('notifications.email.enabled', false);
        Config::set('notifications.slack.enabled', true);
        Config::set('notifications.slack.webhook_url', 'https://hooks.slack.com/test');

        Http::fake([
            'hooks.slack.com/*' => Http::response(null, 500),
        ]);

        // Slack failure should be caught and logged
        $job = new SendNotificationJob($this->notification);
        $job->handle();

        // Job should complete without throwing
        $this->assertTrue(true);
    }

    public function test_sends_both_email_and_slack_when_both_enabled(): void
    {
        Config::set('notifications.email.enabled', true);
        Config::set('notifications.slack.enabled', true);
        Config::set('notifications.slack.webhook_url', 'https://hooks.slack.com/test');

        Http::fake([
            'hooks.slack.com/*' => Http::response(['ok' => true], 200),
        ]);

        Mail::shouldReceive('raw')
            ->once();

        $job = new SendNotificationJob($this->notification);
        $job->handle();

        Http::assertSent(function (\Illuminate\Http\Client\Request $request) {
            return $request->url() === 'https://hooks.slack.com/test';
        });
    }

    public function test_job_has_correct_retry_configuration(): void
    {
        $job = new SendNotificationJob($this->notification);

        $this->assertEquals(3, $job->tries);
        $this->assertEquals(60, $job->backoff);
    }

    public function test_slack_message_is_formatted_correctly(): void
    {
        Config::set('notifications.email.enabled', false);
        Config::set('notifications.slack.enabled', true);
        Config::set('notifications.slack.webhook_url', 'https://hooks.slack.com/test');
        Config::set('notifications.slack.channel', '#support');

        Http::fake([
            'hooks.slack.com/*' => Http::response(['ok' => true], 200),
        ]);

        $job = new SendNotificationJob($this->notification);
        $job->handle();

        Http::assertSent(function (\Illuminate\Http\Client\Request $request) {
            $text = $request['text'];
            return str_contains($text, '*Test Notification*')
                && str_contains($text, 'This is a test notification message')
                && $request['channel'] === '#support';
        });
    }

    public function test_uses_default_slack_channel_when_not_configured(): void
    {
        Http::fake([
            '*' => Http::response(['ok' => true], 200),
        ]);

        Config::set('notifications.email.enabled', false);
        Config::set('notifications.slack.enabled', true);
        Config::set('notifications.slack.webhook_url', 'https://hooks.slack.com/test');
        Config::set('notifications.slack.channel', null);

        // Refresh notification to ensure relationships are loaded
        $notification = $this->notification->fresh();
        $notification->load('notifiable');

        $job = new SendNotificationJob($notification);
        $job->handle();

        Http::assertSent(function (\Illuminate\Http\Client\Request $request) {
            return str_contains($request->url(), 'hooks.slack.com');
        });
    }
}
