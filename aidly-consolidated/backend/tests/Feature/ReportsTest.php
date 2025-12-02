<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;

class ReportsTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected string $token;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();

        $this->admin = User::factory()->create([
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->token = app(\App\Services\JwtService::class)->generateToken($this->admin);
    }

    public function test_can_list_reports(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/reports');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_can_create_report(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Weekly Ticket Summary',
                'description' => 'Summary of tickets for the week',
                'type' => 'ticket',
                'filters' => ['status' => 'open'],
                'columns' => ['ticket_number', 'subject', 'status'],
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Weekly Ticket Summary',
                    'type' => 'ticket',
                ],
            ])
            ->assertJsonStructure([
                'data' => ['id', 'name', 'description', 'type', 'filters', 'columns', 'created_at'],
            ]);
    }

    public function test_create_report_validates_required_fields(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', []);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'type']);
    }

    public function test_create_report_validates_type(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Test Report',
                'type' => 'invalid_type',
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['type']);
    }

    public function test_can_view_report(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Test Report',
                'type' => 'ticket',
            ]);

        $reportId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/reports/{$reportId}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $reportId,
                    'name' => 'Test Report',
                ],
            ]);
    }

    public function test_view_nonexistent_report_returns_404(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/reports/nonexistent-id');

        $response->assertStatus(404)
            ->assertJson(['success' => false, 'message' => 'Report not found']);
    }

    public function test_can_update_report(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Original Name',
                'type' => 'agent',
            ]);

        $reportId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->putJson("/api/v1/reports/{$reportId}", [
                'name' => 'Updated Name',
                'description' => 'New description',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Updated Name',
                    'description' => 'New description',
                ],
            ]);
    }

    public function test_can_delete_report(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'To Delete',
                'type' => 'client',
            ]);

        $reportId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->deleteJson("/api/v1/reports/{$reportId}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Verify deletion
        $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/reports/{$reportId}")
            ->assertStatus(404);
    }

    public function test_can_execute_report(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Executable Report',
                'type' => 'ticket',
            ]);

        $reportId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/reports/{$reportId}/execute", [
                'date_from' => '2024-01-01',
                'date_to' => '2024-12-31',
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data',
                'execution_id',
            ]);
    }

    public function test_execute_nonexistent_report_returns_404(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports/nonexistent/execute');

        $response->assertStatus(404);
    }

    public function test_can_schedule_report(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Scheduled Report',
                'type' => 'ticket',
            ]);

        $reportId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/reports/{$reportId}/schedule", [
                'frequency' => 'weekly',
                'recipients' => ['admin@example.com', 'manager@example.com'],
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertArrayHasKey('schedule', $response->json('data'));
    }

    public function test_schedule_validates_frequency(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Test',
                'type' => 'ticket',
            ]);

        $reportId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/reports/{$reportId}/schedule", [
                'frequency' => 'invalid',
                'recipients' => ['test@example.com'],
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['frequency']);
    }

    public function test_schedule_validates_recipients_email(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Test',
                'type' => 'ticket',
            ]);

        $reportId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/reports/{$reportId}/schedule", [
                'frequency' => 'daily',
                'recipients' => ['not-an-email'],
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['recipients.0']);
    }

    public function test_can_get_report_executions(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/reports', [
                'name' => 'Test',
                'type' => 'ticket',
            ]);

        $reportId = $createResponse->json('data.id');

        // Execute the report twice
        $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/reports/{$reportId}/execute");

        $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/reports/{$reportId}/execute");

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/reports/{$reportId}/executions");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertCount(2, $response->json('data'));
    }

    public function test_unauthenticated_cannot_access_reports(): void
    {
        $response = $this->getJson('/api/v1/reports');

        $response->assertStatus(401);
    }
}
