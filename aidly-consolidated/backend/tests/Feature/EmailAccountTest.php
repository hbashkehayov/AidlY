<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\EmailAccount;
use Illuminate\Foundation\Testing\RefreshDatabase;

class EmailAccountTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $agent;
    protected string $adminToken;
    protected string $agentToken;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create([
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->agent = User::factory()->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        $this->adminToken = app(\App\Services\JwtService::class)->generateToken($this->admin);
        $this->agentToken = app(\App\Services\JwtService::class)->generateToken($this->agent);
    }

    public function test_can_list_email_accounts(): void
    {
        EmailAccount::factory()->count(3)->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/email/accounts');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(3, 'data');
    }

    public function test_default_accounts_listed_first(): void
    {
        EmailAccount::factory()->create(['is_default' => false, 'name' => 'Secondary']);
        EmailAccount::factory()->create(['is_default' => true, 'name' => 'Primary']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/email/accounts');

        $data = $response->json('data');
        $this->assertEquals('Primary', $data[0]['name']);
    }

    public function test_can_create_email_account(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/accounts', [
                'name' => 'Support Email',
                'email' => 'support@example.com',
                'username' => 'support@example.com',
                'password' => 'secret123',
                'imap_host' => 'imap.example.com',
                'imap_port' => 993,
                'imap_encryption' => 'ssl',
                'smtp_host' => 'smtp.example.com',
                'smtp_port' => 587,
                'smtp_encryption' => 'tls',
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Support Email',
                    'email' => 'support@example.com',
                ],
            ]);

        $this->assertDatabaseHas('email_accounts', [
            'email' => 'support@example.com',
        ]);
    }

    public function test_create_account_validates_required_fields(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/accounts', []);

        $response->assertStatus(422)
            ->assertJsonValidationErrors([
                'name', 'email', 'username', 'password',
                'imap_host', 'imap_port', 'imap_encryption',
                'smtp_host', 'smtp_port', 'smtp_encryption',
            ]);
    }

    public function test_create_account_validates_unique_email(): void
    {
        EmailAccount::factory()->create(['email' => 'existing@example.com']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/accounts', [
                'name' => 'Duplicate',
                'email' => 'existing@example.com',
                'username' => 'user',
                'password' => 'pass',
                'imap_host' => 'imap.test.com',
                'imap_port' => 993,
                'imap_encryption' => 'ssl',
                'smtp_host' => 'smtp.test.com',
                'smtp_port' => 587,
                'smtp_encryption' => 'tls',
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['email']);
    }

    public function test_create_account_validates_encryption_values(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/accounts', [
                'name' => 'Test',
                'email' => 'test@example.com',
                'username' => 'user',
                'password' => 'pass',
                'imap_host' => 'imap.test.com',
                'imap_port' => 993,
                'imap_encryption' => 'invalid',
                'smtp_host' => 'smtp.test.com',
                'smtp_port' => 587,
                'smtp_encryption' => 'invalid',
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['imap_encryption', 'smtp_encryption']);
    }

    public function test_can_view_email_account(): void
    {
        $account = EmailAccount::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson("/api/v1/email/accounts/{$account->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $account->id,
                ],
            ]);
    }

    public function test_can_update_email_account(): void
    {
        $account = EmailAccount::factory()->create([
            'name' => 'Old Name',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->putJson("/api/v1/email/accounts/{$account->id}", [
                'name' => 'New Name',
                'is_active' => false,
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'New Name',
                    'is_active' => false,
                ],
            ]);
    }

    public function test_can_delete_email_account(): void
    {
        $account = EmailAccount::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->deleteJson("/api/v1/email/accounts/{$account->id}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseMissing('email_accounts', ['id' => $account->id]);
    }

    public function test_can_get_account_stats(): void
    {
        $account = EmailAccount::factory()->create([
            'is_active' => true,
            'last_fetched_at' => now(),
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson("/api/v1/email/accounts/{$account->id}/stats");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => ['emails_fetched', 'emails_sent', 'last_fetched_at', 'is_active'],
            ]);
    }

    public function test_can_get_agent_accounts(): void
    {
        EmailAccount::factory()->create(['user_id' => $this->agent->id]);
        EmailAccount::factory()->create(['user_id' => null]); // System account

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/email/accounts/agents');

        $response->assertStatus(200);
        $this->assertCount(1, $response->json('data'));
    }

    public function test_can_update_account_by_user(): void
    {
        $account = EmailAccount::factory()->create([
            'user_id' => $this->agent->id,
            'name' => 'Old Name',
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->putJson("/api/v1/email/accounts/user/{$this->agent->id}", [
                'name' => 'Updated Name',
                'is_active' => false,
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('email_accounts', [
            'id' => $account->id,
            'name' => 'Updated Name',
        ]);
    }

    public function test_can_get_gmail_instructions(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/email/gmail/instructions');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => ['steps', 'imap', 'smtp'],
            ]);
    }

    public function test_can_get_gmail_recommended_settings(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/email/gmail/recommended-settings');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'imap_host' => 'imap.gmail.com',
                    'imap_port' => 993,
                    'smtp_host' => 'smtp.gmail.com',
                    'smtp_port' => 587,
                ],
            ]);
    }

    public function test_can_send_email(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/send', [
                'to' => 'recipient@example.com',
                'subject' => 'Test Subject',
                'body_html' => '<p>Test body</p>',
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_send_email_validates_required_fields(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/send', []);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['to', 'subject', 'body_html']);
    }

    public function test_can_send_template_email(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/send-template', [
                'template_id' => 'template-123',
                'to' => 'recipient@example.com',
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_can_send_notification_email(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/send-notification', [
                'ticket_id' => '00000000-0000-0000-0000-000000000001',
                'notification_type' => 'ticket_created',
                'recipient_email' => 'client@example.com',
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_process_to_tickets_endpoint(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/email/process');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_unauthenticated_cannot_access_email_accounts(): void
    {
        $response = $this->getJson('/api/v1/email/accounts');

        $response->assertStatus(401);
    }
}
