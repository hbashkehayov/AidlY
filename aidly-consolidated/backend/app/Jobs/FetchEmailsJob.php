<?php

namespace App\Jobs;

use App\Models\EmailAccount;
use App\Services\EmailService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;

class FetchEmailsJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $backoff = 120;
    public int $timeout = 300;

    public function __construct(
        protected ?string $accountId = null
    ) {}

    public function handle(EmailService $emailService): void
    {
        $query = EmailAccount::where('is_active', true);

        if ($this->accountId) {
            $query->where('id', $this->accountId);
        }

        $accounts = $query->get();

        foreach ($accounts as $account) {
            try {
                $result = $emailService->fetchEmails($account);

                Log::info('Email fetch completed', [
                    'account' => $account->email,
                    'processed' => $result['processed'],
                    'errors' => count($result['errors']),
                ]);

            } catch (\Exception $e) {
                Log::error('Email fetch failed', [
                    'account_id' => $account->id,
                    'error' => $e->getMessage()
                ]);
            }
        }
    }
}
