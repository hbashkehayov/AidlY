<?php

namespace Tests\Unit;

use App\Jobs\FetchEmailsJob;
use App\Models\EmailAccount;
use App\Services\EmailService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Log;
use Mockery;
use Mockery\MockInterface;
use Tests\TestCase;

class FetchEmailsJobTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    public function test_job_processes_all_active_accounts_when_no_account_id(): void
    {
        // Create active and inactive accounts
        $activeAccount1 = EmailAccount::factory()->create(['is_active' => true]);
        $activeAccount2 = EmailAccount::factory()->create(['is_active' => true]);
        $inactiveAccount = EmailAccount::factory()->create(['is_active' => false]);

        $processedAccounts = [];

        $mockEmailService = $this->mock(EmailService::class, function (MockInterface $mock) use (&$processedAccounts) {
            $mock->shouldReceive('fetchEmails')
                ->andReturnUsing(function ($account) use (&$processedAccounts) {
                    $processedAccounts[] = $account->id;
                    return ['processed' => 1, 'errors' => []];
                });
        });

        $job = new FetchEmailsJob();
        $job->handle($mockEmailService);

        // Should process only active accounts
        $this->assertCount(2, $processedAccounts);
        $this->assertContains($activeAccount1->id, $processedAccounts);
        $this->assertContains($activeAccount2->id, $processedAccounts);
        $this->assertNotContains($inactiveAccount->id, $processedAccounts);
    }

    public function test_job_processes_specific_account_when_account_id_provided(): void
    {
        $account1 = EmailAccount::factory()->create(['is_active' => true]);
        $account2 = EmailAccount::factory()->create(['is_active' => true]);

        $processedAccounts = [];

        $mockEmailService = $this->mock(EmailService::class, function (MockInterface $mock) use (&$processedAccounts) {
            $mock->shouldReceive('fetchEmails')
                ->andReturnUsing(function ($account) use (&$processedAccounts) {
                    $processedAccounts[] = $account->id;
                    return ['processed' => 1, 'errors' => []];
                });
        });

        $job = new FetchEmailsJob($account1->id);
        $job->handle($mockEmailService);

        // Should only process the specified account
        $this->assertCount(1, $processedAccounts);
        $this->assertContains($account1->id, $processedAccounts);
    }

    public function test_job_does_not_process_inactive_accounts(): void
    {
        $inactiveAccount = EmailAccount::factory()->create(['is_active' => false]);

        $mockEmailService = $this->mock(EmailService::class, function (MockInterface $mock) {
            $mock->shouldNotReceive('fetchEmails');
        });

        $job = new FetchEmailsJob($inactiveAccount->id);
        $job->handle($mockEmailService);

        // No assertions needed - mock will fail if fetchEmails is called
        $this->assertTrue(true);
    }

    public function test_job_continues_processing_after_account_error(): void
    {
        $account1 = EmailAccount::factory()->create(['is_active' => true]);
        $account2 = EmailAccount::factory()->create(['is_active' => true]);

        $callCount = 0;

        $mockEmailService = $this->mock(EmailService::class, function (MockInterface $mock) use ($account1, &$callCount) {
            $mock->shouldReceive('fetchEmails')
                ->andReturnUsing(function ($account) use ($account1, &$callCount) {
                    $callCount++;
                    if ($account->id === $account1->id) {
                        throw new \Exception('Connection failed');
                    }
                    return ['processed' => 1, 'errors' => []];
                });
        });

        Log::shouldReceive('info')->andReturnNull();
        Log::shouldReceive('error')->once()->andReturnNull();

        $job = new FetchEmailsJob();
        $job->handle($mockEmailService);

        // Both accounts should be attempted
        $this->assertEquals(2, $callCount);
    }

    public function test_job_logs_successful_fetch(): void
    {
        $account = EmailAccount::factory()->create(['is_active' => true, 'email' => 'test@example.com']);

        $mockEmailService = $this->mock(EmailService::class, function (MockInterface $mock) {
            $mock->shouldReceive('fetchEmails')
                ->once()
                ->andReturn(['processed' => 5, 'errors' => []]);
        });

        Log::shouldReceive('info')
            ->once()
            ->withArgs(function ($message, $context) {
                return $message === 'Email fetch completed'
                    && $context['account'] === 'test@example.com'
                    && $context['processed'] === 5
                    && $context['errors'] === 0;
            });

        $job = new FetchEmailsJob($account->id);
        $job->handle($mockEmailService);

        // Mockery expectations verify the logging behavior
        $this->assertTrue(true);
    }

    public function test_job_logs_errors_from_email_service(): void
    {
        $account = EmailAccount::factory()->create(['is_active' => true, 'email' => 'test@example.com']);

        $mockEmailService = $this->mock(EmailService::class, function (MockInterface $mock) {
            $mock->shouldReceive('fetchEmails')
                ->once()
                ->andReturn(['processed' => 3, 'errors' => ['Error 1', 'Error 2']]);
        });

        Log::shouldReceive('info')
            ->once()
            ->withArgs(function ($message, $context) {
                return $context['errors'] === 2;
            });

        $job = new FetchEmailsJob($account->id);
        $job->handle($mockEmailService);

        // Mockery expectations verify the logging behavior
        $this->assertTrue(true);
    }

    public function test_job_has_correct_retry_configuration(): void
    {
        $job = new FetchEmailsJob();

        $this->assertEquals(3, $job->tries);
        $this->assertEquals(120, $job->backoff);
        $this->assertEquals(300, $job->timeout);
    }

    public function test_job_handles_no_accounts(): void
    {
        // No accounts in database

        $mockEmailService = $this->mock(EmailService::class, function (MockInterface $mock) {
            $mock->shouldNotReceive('fetchEmails');
        });

        $job = new FetchEmailsJob();
        $job->handle($mockEmailService);

        // Should complete without errors
        $this->assertTrue(true);
    }

    public function test_job_only_queries_active_accounts_with_specific_id(): void
    {
        $activeAccount = EmailAccount::factory()->create(['is_active' => true]);
        $inactiveAccount = EmailAccount::factory()->create(['is_active' => false]);

        $mockEmailService = $this->mock(EmailService::class, function (MockInterface $mock) {
            $mock->shouldNotReceive('fetchEmails');
        });

        // Try to fetch the inactive account by ID
        $job = new FetchEmailsJob($inactiveAccount->id);
        $job->handle($mockEmailService);

        // Mock verification ensures fetchEmails was not called
        $this->assertTrue(true);
    }
}
