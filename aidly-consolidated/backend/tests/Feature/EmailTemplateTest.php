<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;

class EmailTemplateTest extends TestCase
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

    public function test_can_list_email_templates(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/templates');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_can_get_template_categories(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/templates/categories');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    '*' => ['id', 'name'],
                ],
            ]);
    }

    public function test_can_create_default_templates(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates/create-defaults');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Verify defaults were created
        $listResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/templates');

        $this->assertGreaterThan(0, count($listResponse->json('data')));
    }

    public function test_can_create_email_template(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates', [
                'name' => 'Welcome Email',
                'subject' => 'Welcome to {{company_name}}!',
                'body_html' => '<p>Hello {{client_name}},</p><p>Welcome aboard!</p>',
                'category' => 'client',
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Welcome Email',
                    'category' => 'client',
                ],
            ])
            ->assertJsonStructure([
                'data' => ['id', 'name', 'subject', 'body_html', 'body_plain', 'variables'],
            ]);
    }

    public function test_create_template_extracts_variables(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates', [
                'name' => 'Test Template',
                'subject' => 'Hello {{name}}',
                'body_html' => '<p>{{greeting}} {{name}}, your ticket {{ticket_number}} is ready.</p>',
                'category' => 'ticket',
            ]);

        $response->assertStatus(201);
        $variables = $response->json('data.variables');
        $this->assertContains('name', $variables);
        $this->assertContains('greeting', $variables);
        $this->assertContains('ticket_number', $variables);
    }

    public function test_create_template_validates_required_fields(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates', []);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'subject', 'body_html', 'category']);
    }

    public function test_can_view_email_template(): void
    {
        // Create a template first
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates', [
                'name' => 'Test Template',
                'subject' => 'Test Subject',
                'body_html' => '<p>Test body</p>',
                'category' => 'system',
            ]);

        $templateId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/email/templates/{$templateId}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $templateId,
                    'name' => 'Test Template',
                ],
            ]);
    }

    public function test_view_nonexistent_template_returns_404(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/templates/nonexistent-id');

        $response->assertStatus(404)
            ->assertJson(['success' => false, 'message' => 'Template not found']);
    }

    public function test_can_update_email_template(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates', [
                'name' => 'Original Name',
                'subject' => 'Original Subject',
                'body_html' => '<p>Original body</p>',
                'category' => 'ticket',
            ]);

        $templateId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->putJson("/api/v1/email/templates/{$templateId}", [
                'name' => 'Updated Name',
                'subject' => 'Updated Subject',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Updated Name',
                    'subject' => 'Updated Subject',
                ],
            ]);
    }

    public function test_update_nonexistent_template_returns_404(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->putJson('/api/v1/email/templates/nonexistent-id', [
                'name' => 'New Name',
            ]);

        $response->assertStatus(404);
    }

    public function test_can_delete_email_template(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates', [
                'name' => 'To Delete',
                'subject' => 'Subject',
                'body_html' => '<p>Body</p>',
                'category' => 'system',
            ]);

        $templateId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->deleteJson("/api/v1/email/templates/{$templateId}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Verify deletion
        $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/email/templates/{$templateId}")
            ->assertStatus(404);
    }

    public function test_can_get_template_variables(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates', [
                'name' => 'Variable Test',
                'subject' => 'Hello {{name}}',
                'body_html' => '<p>{{greeting}} {{name}}</p>',
                'category' => 'client',
            ]);

        $templateId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson("/api/v1/email/templates/{$templateId}/variables");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $variables = $response->json('data');
        $this->assertContains('name', $variables);
        $this->assertContains('greeting', $variables);
    }

    public function test_can_preview_template_with_variables(): void
    {
        $createResponse = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/templates', [
                'name' => 'Preview Test',
                'subject' => 'Hello {{name}}!',
                'body_html' => '<p>Dear {{name}}, your ticket {{ticket_number}} is ready.</p>',
                'category' => 'ticket',
            ]);

        $templateId = $createResponse->json('data.id');

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson("/api/v1/email/templates/{$templateId}/preview", [
                'variables' => [
                    'name' => 'John',
                    'ticket_number' => 'TKT-001',
                ],
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'subject' => 'Hello John!',
                ],
            ]);

        $this->assertStringContainsString('Dear John', $response->json('data.body_html'));
        $this->assertStringContainsString('TKT-001', $response->json('data.body_html'));
    }

    public function test_unauthenticated_cannot_access_templates(): void
    {
        $response = $this->getJson('/api/v1/email/templates');

        $response->assertStatus(401);
    }
}
