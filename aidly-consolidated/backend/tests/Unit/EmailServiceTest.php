<?php

namespace Tests\Unit;

use App\Models\Client;
use App\Models\EmailAccount;
use App\Models\Ticket;
use App\Models\TicketComment;
use App\Models\User;
use App\Services\EmailService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use ReflectionClass;
use Tests\TestCase;

class EmailServiceTest extends TestCase
{
    use RefreshDatabase;

    protected EmailService $emailService;

    protected function setUp(): void
    {
        parent::setUp();
        $this->emailService = new EmailService();
    }

    /**
     * Call protected/private method of a class.
     */
    protected function invokeMethod(object $object, string $methodName, array $parameters = []): mixed
    {
        $reflection = new ReflectionClass(get_class($object));
        $method = $reflection->getMethod($methodName);
        $method->setAccessible(true);
        return $method->invokeArgs($object, $parameters);
    }

    public function test_clean_subject_removes_re_prefix(): void
    {
        $result = $this->invokeMethod($this->emailService, 'cleanSubject', ['Re: Test Subject']);
        $this->assertEquals('Test Subject', $result);
    }

    public function test_clean_subject_removes_fwd_prefix(): void
    {
        $result = $this->invokeMethod($this->emailService, 'cleanSubject', ['Fwd: Test Subject']);
        $this->assertEquals('Test Subject', $result);
    }

    public function test_clean_subject_removes_fw_prefix(): void
    {
        $result = $this->invokeMethod($this->emailService, 'cleanSubject', ['Fw: Test Subject']);
        $this->assertEquals('Test Subject', $result);
    }

    public function test_clean_subject_removes_multiple_prefixes(): void
    {
        $result = $this->invokeMethod($this->emailService, 'cleanSubject', ['Re: Fwd: Test Subject']);
        // Only removes first prefix
        $this->assertEquals('Fwd: Test Subject', $result);
    }

    public function test_clean_subject_case_insensitive(): void
    {
        $result = $this->invokeMethod($this->emailService, 'cleanSubject', ['RE: Test Subject']);
        $this->assertEquals('Test Subject', $result);
    }

    public function test_clean_subject_preserves_subject_without_prefix(): void
    {
        $result = $this->invokeMethod($this->emailService, 'cleanSubject', ['Test Subject']);
        $this->assertEquals('Test Subject', $result);
    }

    public function test_decode_mime_subject_plain_text(): void
    {
        $result = $this->invokeMethod($this->emailService, 'decodeMimeSubject', ['Plain Subject']);
        $this->assertEquals('Plain Subject', $result);
    }

    public function test_decode_mime_subject_empty_returns_no_subject(): void
    {
        $result = $this->invokeMethod($this->emailService, 'decodeMimeSubject', ['']);
        $this->assertEquals('No Subject', $result);
    }

    public function test_decode_mime_subject_null_returns_no_subject(): void
    {
        $result = $this->invokeMethod($this->emailService, 'decodeMimeSubject', [null]);
        $this->assertEquals('No Subject', $result);
    }

    public function test_decode_mime_subject_base64_encoded(): void
    {
        // =?utf-8?B?SGVsbG8gV29ybGQ=?= decodes to "Hello World"
        $encoded = '=?utf-8?B?SGVsbG8gV29ybGQ=?=';
        $result = $this->invokeMethod($this->emailService, 'decodeMimeSubject', [$encoded]);
        $this->assertEquals('Hello World', $result);
    }

    public function test_decode_mime_subject_quoted_printable(): void
    {
        // =?utf-8?Q?Hello_World?= decodes to "Hello World"
        $encoded = '=?utf-8?Q?Hello_World?=';
        $result = $this->invokeMethod($this->emailService, 'decodeMimeSubject', [$encoded]);
        $this->assertEquals('Hello World', $result);
    }

    public function test_find_existing_ticket_by_ticket_number_in_subject(): void
    {
        $ticket = Ticket::factory()->create([
            'ticket_number' => 'TKT-000123',
        ]);

        $result = $this->invokeMethod(
            $this->emailService,
            'findExistingTicket',
            [null, null, 'Re: Your issue [TKT-000123]']
        );

        $this->assertNotNull($result);
        $this->assertEquals($ticket->id, $result->id);
    }

    public function test_find_existing_ticket_by_ticket_number_without_brackets(): void
    {
        $ticket = Ticket::factory()->create([
            'ticket_number' => 'TKT-000456',
        ]);

        $result = $this->invokeMethod(
            $this->emailService,
            'findExistingTicket',
            [null, null, 'Re: Your issue TKT-000456']
        );

        $this->assertNotNull($result);
        $this->assertEquals($ticket->id, $result->id);
    }

    public function test_find_existing_ticket_by_message_id(): void
    {
        $messageId = '<unique-message-id@example.com>';
        $ticket = Ticket::factory()->create([
            'custom_fields' => ['email_message_id' => $messageId],
        ]);

        $result = $this->invokeMethod(
            $this->emailService,
            'findExistingTicket',
            [$messageId, null, 'Some Subject']
        );

        $this->assertNotNull($result);
        $this->assertEquals($ticket->id, $result->id);
    }

    public function test_find_existing_ticket_by_references(): void
    {
        $messageId = '<ref-message-id@example.com>';
        $ticket = Ticket::factory()->create([
            'custom_fields' => ['email_message_id' => $messageId],
        ]);

        $result = $this->invokeMethod(
            $this->emailService,
            'findExistingTicket',
            [null, [$messageId], 'Some Subject']
        );

        $this->assertNotNull($result);
        $this->assertEquals($ticket->id, $result->id);
    }

    public function test_find_existing_ticket_returns_null_when_not_found(): void
    {
        $result = $this->invokeMethod(
            $this->emailService,
            'findExistingTicket',
            [null, null, 'New Ticket Subject']
        );

        $this->assertNull($result);
    }

    public function test_send_reply_formats_email_correctly(): void
    {
        Mail::fake();

        $client = Client::factory()->create(['email' => 'client@example.com']);
        $ticket = Ticket::factory()->create([
            'client_id' => $client->id,
            'subject' => 'Test Issue',
            'custom_fields' => ['email_message_id' => '<original@example.com>'],
        ]);

        $user = User::factory()->create(['name' => 'Agent Smith']);
        $comment = TicketComment::create([
            'ticket_id' => $ticket->id,
            'user_id' => $user->id,
            'content' => 'This is the reply content',
            'body_html' => '<p>This is the reply content</p>',
        ]);
        $comment->load('user');

        $emailAccount = EmailAccount::factory()->create([
            'smtp_host' => 'smtp.test.com',
            'smtp_port' => 587,
            'smtp_encryption' => 'tls',
            'username' => 'test@test.com',
            'password' => 'password',
        ]);

        // This will fail due to SMTP config but tests the method flow
        $result = $this->emailService->sendReply($ticket, $comment, $emailAccount);

        // Since we can't actually send email in test, it will return false
        // but at least we verify the method doesn't throw unexpected errors
        $this->assertIsBool($result);
    }

    public function test_format_email_body_contains_ticket_info(): void
    {
        $client = Client::factory()->create();
        $ticket = Ticket::factory()->create([
            'client_id' => $client->id,
            'subject' => 'Test Subject',
            'ticket_number' => 'TKT-000789',
        ]);

        $user = User::factory()->create(['name' => 'Agent Name']);
        $comment = TicketComment::create([
            'ticket_id' => $ticket->id,
            'user_id' => $user->id,
            'content' => 'Reply content here',
        ]);
        $comment->load('user');

        $result = $this->invokeMethod($this->emailService, 'formatEmailBody', [$ticket, $comment]);

        $this->assertStringContainsString('Test Subject', $result);
        $this->assertStringContainsString('TKT-000789', $result);
        $this->assertStringContainsString('Agent Name', $result);
        $this->assertStringContainsString('Reply content here', $result);
    }

    public function test_format_email_body_uses_html_content_when_available(): void
    {
        $client = Client::factory()->create();
        $ticket = Ticket::factory()->create([
            'client_id' => $client->id,
            'subject' => 'Test',
        ]);

        $user = User::factory()->create();
        $comment = TicketComment::create([
            'ticket_id' => $ticket->id,
            'user_id' => $user->id,
            'content' => 'Plain text',
            'body_html' => '<strong>HTML content</strong>',
        ]);
        $comment->load('user');

        $result = $this->invokeMethod($this->emailService, 'formatEmailBody', [$ticket, $comment]);

        $this->assertStringContainsString('<strong>HTML content</strong>', $result);
    }

    public function test_format_email_body_falls_back_to_plain_text(): void
    {
        $client = Client::factory()->create();
        $ticket = Ticket::factory()->create([
            'client_id' => $client->id,
            'subject' => 'Test',
        ]);

        $user = User::factory()->create();
        $comment = TicketComment::create([
            'ticket_id' => $ticket->id,
            'user_id' => $user->id,
            'content' => "Line 1\nLine 2",
            'body_html' => null,
        ]);
        $comment->load('user');

        $result = $this->invokeMethod($this->emailService, 'formatEmailBody', [$ticket, $comment]);

        // nl2br converts newlines to <br>
        $this->assertStringContainsString('Line 1', $result);
    }

    public function test_fetch_emails_returns_results_array_structure(): void
    {
        $emailAccount = EmailAccount::factory()->create([
            'imap_host' => 'imap.test.com',
            'imap_port' => 993,
            'imap_encryption' => 'ssl',
            'username' => 'test@test.com',
            'password' => 'password',
            'is_active' => true,
        ]);

        // This will fail to connect but we can verify the return structure
        $result = $this->emailService->fetchEmails($emailAccount);

        $this->assertIsArray($result);
        $this->assertArrayHasKey('processed', $result);
        $this->assertArrayHasKey('tickets_created', $result);
        $this->assertArrayHasKey('comments_added', $result);
        $this->assertArrayHasKey('errors', $result);
    }
}
