<?php

namespace App\Console\Commands;

use App\Jobs\FetchEmailsJob;
use Illuminate\Console\Command;

class FetchEmailsCommand extends Command
{
    protected $signature = 'emails:fetch {--account= : Specific account ID to fetch from}';
    protected $description = 'Fetch emails from all active email accounts';

    public function handle(): int
    {
        $accountId = $this->option('account');

        $this->info('Dispatching email fetch job...');

        FetchEmailsJob::dispatch($accountId);

        $this->info('Job dispatched successfully.');

        return Command::SUCCESS;
    }
}
