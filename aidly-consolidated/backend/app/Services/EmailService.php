<?php

namespace App\Services;

use App\Models\EmailAccount;
use App\Models\Ticket;
use App\Models\Client;
use App\Models\TicketComment;
use Webklex\PHPIMAP\ClientManager;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use App\Services\AI\GeminiProvider;
use App\Services\NotificationService;

class EmailService
{
    protected ClientManager $clientManager;
    protected NotificationService $notificationService;

    public function __construct()
    {
        $this->clientManager = new ClientManager();
        $this->notificationService = new NotificationService();
    }

    /**
     * Fetch emails from an IMAP account and create tickets
     */
    public function fetchEmails(EmailAccount $account): array
    {
        $results = ['processed' => 0, 'tickets_created' => 0, 'comments_added' => 0, 'errors' => []];

        try {
            $client = $this->clientManager->make([
                'host' => $account->imap_host,
                'port' => $account->imap_port,
                'encryption' => $account->imap_encryption,
                'validate_cert' => true,
                'username' => $account->username,
                'password' => $account->getDecryptedPassword(),
                'protocol' => 'imap',
            ]);

            $client->connect();
            $inbox = $client->getFolder('INBOX');
            $messages = $inbox->query()->unseen()->get();

            foreach ($messages as $message) {
                try {
                    $this->processEmail($message, $account);
                    $results['processed']++;
                    $message->setFlag('Seen');
                } catch (\Exception $e) {
                    $results['errors'][] = $e->getMessage();
                    Log::error('Email processing error', ['error' => $e->getMessage()]);
                }
            }

            $account->update(['last_fetched_at' => now()]);
            $client->disconnect();

        } catch (\Exception $e) {
            $results['errors'][] = $e->getMessage();
            Log::error('IMAP connection error', ['account' => $account->email, 'error' => $e->getMessage()]);
        }

        return $results;
    }

    /**
     * Process a single email message
     */
    protected function processEmail($message, EmailAccount $account): void
    {
        $fromAddress = $message->getFrom()[0]->mail ?? null;
        $subject = $this->decodeMimeSubject($message->getSubject());
        $body = $message->getTextBody() ?? strip_tags($message->getHTMLBody() ?? '');
        $bodyHtml = $message->getHTMLBody();
        $messageId = (string) $message->getMessageId();

        // Handle IMAP Attribute objects - convert to string/array
        $inReplyToAttr = $message->getInReplyTo();
        $inReplyTo = $inReplyToAttr ? (string) $inReplyToAttr : null;

        $referencesAttr = $message->getReferences();
        $references = null;
        if ($referencesAttr) {
            $refValue = $referencesAttr->toString();
            $references = $refValue ? preg_split('/\s+/', trim($refValue)) : null;
        }

        if (!$fromAddress) {
            throw new \Exception('No sender address found');
        }

        // Find or create client - decode MIME-encoded name if present
        $senderName = $message->getFrom()[0]->personal ?? $fromAddress;
        $decodedName = $this->decodeMimeString($senderName);

        $client = Client::firstOrCreate(
            ['email' => $fromAddress],
            ['name' => $decodedName]
        );

        // Update client name if it was previously stored encoded
        if ($client->wasRecentlyCreated === false && $this->isMimeEncoded($client->name)) {
            $client->update(['name' => $this->decodeMimeString($client->name)]);
        }

        // Check if this is a reply to existing ticket
        $existingTicket = $this->findExistingTicket($inReplyTo, $references, $subject);

        if ($existingTicket) {
            // Add as comment to existing ticket
            $comment = TicketComment::create([
                'ticket_id' => $existingTicket->id,
                'client_id' => $client->id,
                'content' => $body,
                'body_html' => $bodyHtml,
                'body_plain' => $body,
                'from_address' => $fromAddress,
                'subject' => $subject,
            ]);

            // Reopen ticket if it was resolved
            if ($existingTicket->status === Ticket::STATUS_RESOLVED) {
                $existingTicket->update(['status' => Ticket::STATUS_OPEN]);
            }

            // Send notification for new comment
            try {
                $this->notificationService->notifyCommentAdded($existingTicket, $comment, $client);
            } catch (\Exception $e) {
                Log::warning('Failed to send comment notification', ['error' => $e->getMessage()]);
            }
        } else {
            // Create new ticket
            $ticket = Ticket::create([
                'subject' => $this->cleanSubject($subject),
                'description' => $body,
                'description_html' => $bodyHtml,
                'client_id' => $client->id,
                'source' => 'email',
                'status' => Ticket::STATUS_OPEN,
                'priority' => Ticket::PRIORITY_MEDIUM,
                'custom_fields' => [
                    'email_message_id' => $messageId,
                    'original_from' => $fromAddress,
                ],
            ]);

            // Use AI to determine priority
            $this->setAIPriority($ticket, $subject, $body);

            // Send notification for new ticket
            try {
                $this->notificationService->notifyTicketCreated($ticket);
            } catch (\Exception $e) {
                Log::warning('Failed to send ticket notification', ['error' => $e->getMessage()]);
            }
        }
    }

    /**
     * Find existing ticket by message threading
     */
    protected function findExistingTicket(?string $inReplyTo, ?array $references, string $subject): ?Ticket
    {
        // Try to find by In-Reply-To header
        if ($inReplyTo) {
            $ticket = Ticket::whereRaw("custom_fields->>'email_message_id' = ?", [$inReplyTo])->first();
            if ($ticket) return $ticket;
        }

        // Try to find by References header
        if ($references) {
            foreach ($references as $ref) {
                $ticket = Ticket::whereRaw("custom_fields->>'email_message_id' = ?", [$ref])->first();
                if ($ticket) return $ticket;
            }
        }

        // Try to find by ticket number in subject (Re: Subject [TKT-000001])
        if (preg_match('/\[?(TKT-\d{6})\]?/', $subject, $matches)) {
            return Ticket::where('ticket_number', $matches[1])->first();
        }

        return null;
    }

    /**
     * Clean subject line (remove Re:, Fwd:, etc.)
     */
    protected function cleanSubject(string $subject): string
    {
        return trim(preg_replace('/^(Re|Fwd|Fw):\s*/i', '', $subject));
    }

    /**
     * Decode MIME-encoded subject (RFC 2047)
     * Handles formats like: =?utf-8?B?base64encoded?= or =?utf-8?Q?quoted-printable?=
     */
    protected function decodeMimeSubject(?string $subject): string
    {
        if (empty($subject)) {
            return 'No Subject';
        }

        // Check if subject contains MIME encoding
        if (strpos($subject, '=?') !== false) {
            // Try iconv_mime_decode first (more reliable)
            $decoded = @iconv_mime_decode($subject, ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8');

            if ($decoded !== false && !empty(trim($decoded))) {
                return trim($decoded);
            }

            // Fallback to mb_decode_mimeheader
            $decoded = @mb_decode_mimeheader($subject);

            if (!empty(trim($decoded))) {
                return trim($decoded);
            }

            // Manual fallback for Base64 encoded subjects
            if (preg_match_all('/=\?([^?]+)\?([BQ])\?([^?]+)\?=/i', $subject, $matches, PREG_SET_ORDER)) {
                $decoded = '';
                foreach ($matches as $match) {
                    $charset = $match[1];
                    $encoding = strtoupper($match[2]);
                    $text = $match[3];

                    if ($encoding === 'B') {
                        $decodedPart = base64_decode($text);
                    } else {
                        $decodedPart = quoted_printable_decode(str_replace('_', ' ', $text));
                    }

                    // Convert to UTF-8 if needed
                    if (strtoupper($charset) !== 'UTF-8') {
                        $decodedPart = @iconv($charset, 'UTF-8//IGNORE', $decodedPart);
                    }

                    $decoded .= $decodedPart;
                }

                if (!empty(trim($decoded))) {
                    return trim($decoded);
                }
            }
        }

        $trimmed = trim($subject);
        return !empty($trimmed) ? $trimmed : 'No Subject';
    }

    /**
     * Check if a string is MIME encoded (RFC 2047)
     */
    protected function isMimeEncoded(?string $string): bool
    {
        if (empty($string)) {
            return false;
        }
        return strpos($string, '=?') !== false && strpos($string, '?=') !== false;
    }

    /**
     * Decode a MIME-encoded string (RFC 2047)
     * Works for names, subjects, and other header values
     */
    protected function decodeMimeString(?string $string): string
    {
        if (empty($string)) {
            return '';
        }

        // If not MIME encoded, return as-is
        if (!$this->isMimeEncoded($string)) {
            return trim($string);
        }

        // Try iconv_mime_decode first (most reliable)
        $decoded = @iconv_mime_decode($string, ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8');
        if ($decoded !== false && !empty(trim($decoded))) {
            return trim($decoded);
        }

        // Fallback to mb_decode_mimeheader
        $decoded = @mb_decode_mimeheader($string);
        if (!empty(trim($decoded))) {
            return trim($decoded);
        }

        // Manual fallback for Base64/Quoted-Printable encoded strings
        if (preg_match_all('/=\?([^?]+)\?([BQ])\?([^?]+)\?=/i', $string, $matches, PREG_SET_ORDER)) {
            $decoded = '';
            foreach ($matches as $match) {
                $charset = $match[1];
                $encoding = strtoupper($match[2]);
                $text = $match[3];

                if ($encoding === 'B') {
                    $decodedPart = base64_decode($text);
                } else {
                    $decodedPart = quoted_printable_decode(str_replace('_', ' ', $text));
                }

                // Convert to UTF-8 if needed
                if (strtoupper($charset) !== 'UTF-8') {
                    $decodedPart = @iconv($charset, 'UTF-8//IGNORE', $decodedPart);
                }

                $decoded .= $decodedPart;
            }

            if (!empty(trim($decoded))) {
                return trim($decoded);
            }
        }

        // Return original if decoding fails
        return trim($string);
    }

    /**
     * Use AI to analyze and set ticket priority
     */
    protected function setAIPriority(Ticket $ticket, string $subject, string $body): void
    {
        if (!GeminiProvider::isEnabled()) {
            return;
        }

        try {
            $provider = new GeminiProvider();
            $text = "Subject: {$subject}\n\nDescription: {$body}";

            $result = $provider->summarize([
                'text' => $text,
                'subject' => $subject,
                'include_key_points' => false,
                'include_action_items' => false,
                'include_sentiment' => true,
            ]);

            if (isset($result['urgency_indicator'])) {
                $priority = match (strtolower($result['urgency_indicator'])) {
                    'low' => Ticket::PRIORITY_LOW,
                    'medium' => Ticket::PRIORITY_MEDIUM,
                    'high' => Ticket::PRIORITY_HIGH,
                    'critical' => Ticket::PRIORITY_URGENT,
                    default => Ticket::PRIORITY_MEDIUM,
                };

                $ticket->update(['priority' => $priority]);

                Log::info('AI set ticket priority on creation', [
                    'ticket_id' => $ticket->id,
                    'ticket_number' => $ticket->ticket_number,
                    'priority' => $priority,
                    'urgency_indicator' => $result['urgency_indicator'],
                ]);
            }
        } catch (\Exception $e) {
            Log::warning('Failed to set AI priority for ticket', [
                'ticket_id' => $ticket->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Send email reply
     */
    public function sendReply(Ticket $ticket, TicketComment $comment, EmailAccount $account): bool
    {
        try {
            $clientEmail = $ticket->client->email;
            $subject = "Re: {$ticket->subject} [#{$ticket->ticket_number}]";

            $config = [
                'transport' => 'smtp',
                'host' => $account->smtp_host,
                'port' => $account->smtp_port,
                'encryption' => $account->smtp_encryption,
                'username' => $account->username,
                'password' => $account->getDecryptedPassword(),
            ];

            config(['mail.mailers.dynamic' => $config]);

            // Purge cached mailer to reload with new config
            Mail::purge('dynamic');

            Mail::mailer('dynamic')->send([], [], function ($message) use ($clientEmail, $subject, $comment, $account, $ticket) {
                $message->to($clientEmail)
                    ->from($account->email, config('app.name'))
                    ->subject($subject)
                    ->html($this->formatEmailBody($ticket, $comment));

                // Add threading headers
                if ($originalMessageId = $ticket->custom_fields['email_message_id'] ?? null) {
                    $message->getHeaders()->addTextHeader('In-Reply-To', $originalMessageId);
                    $message->getHeaders()->addTextHeader('References', $originalMessageId);
                }
            });

            return true;
        } catch (\Exception $e) {
            Log::error('Failed to send email reply', [
                'ticket_id' => $ticket->id,
                'error' => $e->getMessage()
            ]);
            return false;
        }
    }

    protected function formatEmailBody(Ticket $ticket, TicketComment $comment): string
    {
        $authorName = $comment->user ? $comment->user->name : 'Support Team';
        $content = $comment->body_html ?? nl2br($comment->content);

        return <<<HTML
        <html>
        <body style="font-family: Arial, sans-serif; color: #333;">
            <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #2c3e50;">Re: {$ticket->subject}</h2>
                <div style="background-color: #f8f9fa; border-left: 4px solid #007bff; padding: 15px; margin: 20px 0;">
                    <p style="margin: 0 0 10px 0;"><strong>From:</strong> {$authorName}</p>
                    <div style="margin-top: 15px;">{$content}</div>
                </div>
                <p style="color: #666; font-size: 12px;">Ticket #{$ticket->ticket_number}</p>
            </div>
        </body>
        </html>
        HTML;
    }
}
