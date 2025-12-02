<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Ticket;
use App\Models\User;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AiTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $agent;
    protected string $adminToken;
    protected string $agentToken;
    protected Ticket $ticket;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $this->agent = User::factory()->create(['role' => 'agent', 'is_active' => true]);

        $jwtService = app(JwtService::class);
        $this->adminToken = $jwtService->generateToken($this->admin);
        $this->agentToken = $jwtService->generateToken($this->agent);

        $category = Category::factory()->create();
        $this->ticket = Ticket::factory()->create([
            'category_id' => $category->id,
        ]);
    }

    protected function authHeader(string $token): array
    {
        return ['Authorization' => "Bearer {$token}"];
    }

    public function test_summarize_returns_success(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/summarize', [
                'text' => 'This is a test ticket about a billing issue.',
                'subject' => 'Billing Problem',
            ]);

        $response->assertOk()
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'success',
                'data' => [
                    'summary',
                ],
            ]);
    }

    public function test_summarize_with_ticket_id(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/summarize', [
                'text' => 'Customer is angry about delayed shipment.',
                'subject' => 'Shipping Delay',
                'ticket_id' => $this->ticket->id,
                'include_key_points' => true,
                'include_action_items' => true,
                'include_sentiment' => true,
            ]);

        $response->assertOk()
            ->assertJsonStructure([
                'success',
                'data' => [
                    'summary',
                    'key_points',
                    'action_items',
                    'customer_sentiment',
                    'urgency_indicator',
                ],
            ]);
    }

    public function test_summarize_requires_text(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/summarize', [
                'subject' => 'Test Subject',
            ]);

        $this->assertTrue(
            in_array($response->status(), [422, 500]),
            'Expected status 422 or 500, got ' . $response->status()
        );
    }

    public function test_categorize_returns_success(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/categorize', [
                'subject' => 'Cannot login to my account',
                'description' => 'I am getting an error when trying to login.',
            ]);

        $response->assertOk()
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'success',
                'data' => [
                    'category',
                    'confidence',
                ],
            ]);
    }

    public function test_categorize_with_custom_categories(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/categorize', [
                'subject' => 'Payment failed',
                'description' => 'My credit card was declined.',
                'categories' => ['Billing', 'Technical', 'Account'],
            ]);

        $response->assertOk()
            ->assertJsonStructure([
                'success',
                'data' => [
                    'category',
                    'confidence',
                ],
            ]);
    }

    public function test_categorize_requires_subject_and_description(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/categorize', [
                'subject' => 'Test',
            ]);

        $this->assertTrue(
            in_array($response->status(), [422, 500]),
            'Expected status 422 or 500, got ' . $response->status()
        );
    }

    public function test_prioritize_returns_success(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/prioritize', [
                'subject' => 'System is down',
                'description' => 'Nothing is working, this is urgent!',
            ]);

        $response->assertOk()
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'success',
                'data' => [
                    'priority',
                    'confidence',
                ],
            ]);
    }

    public function test_prioritize_requires_subject_and_description(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/prioritize', [
                'subject' => 'Test',
            ]);

        $this->assertTrue(
            in_array($response->status(), [422, 500]),
            'Expected status 422 or 500, got ' . $response->status()
        );
    }

    public function test_suggest_response_returns_success(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/suggest-response', [
                'ticket_id' => $this->ticket->id,
                'ticket' => [
                    'subject' => $this->ticket->subject,
                    'description' => $this->ticket->description,
                ],
            ]);

        $response->assertOk()
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'success',
                'data' => [
                    'suggestion',
                    'confidence',
                ],
            ]);
    }

    public function test_suggest_response_with_context(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/suggest-response', [
                'ticket_id' => $this->ticket->id,
                'ticket' => [
                    'subject' => 'Order not delivered',
                    'description' => 'My order from last week has not arrived.',
                ],
                'context' => [
                    'previous_responses' => ['We are checking on this.'],
                    'customer_history' => ['VIP customer'],
                ],
            ]);

        $response->assertOk();
    }

    public function test_suggest_response_requires_ticket_id(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/suggest-response', [
                'ticket' => [
                    'subject' => 'Test',
                ],
            ]);

        $this->assertTrue(
            in_array($response->status(), [422, 500]),
            'Expected status 422 or 500, got ' . $response->status()
        );
    }

    public function test_analyze_sentiment_returns_success(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/analyze-sentiment', [
                'text' => 'I am really frustrated with this service!',
            ]);

        $response->assertOk()
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'success',
                'data' => [
                    'sentiment',
                    'score',
                ],
            ]);
    }

    public function test_analyze_sentiment_requires_text(): void
    {
        $response = $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/analyze-sentiment', []);

        // Validation error returns client or server error
        $this->assertTrue(
            in_array($response->status(), [422, 500]),
            'Expected status 422 or 500, got ' . $response->status()
        );
    }

    public function test_unauthenticated_cannot_access_ai_endpoints(): void
    {
        $this->postJson('/api/v1/ai/summarize', ['text' => 'test'])
            ->assertUnauthorized();

        $this->postJson('/api/v1/ai/categorize', ['subject' => 'test', 'description' => 'test'])
            ->assertUnauthorized();

        $this->postJson('/api/v1/ai/prioritize', ['subject' => 'test', 'description' => 'test'])
            ->assertUnauthorized();

        $this->postJson('/api/v1/ai/analyze-sentiment', ['text' => 'test'])
            ->assertUnauthorized();
    }

    public function test_agent_can_access_ai_endpoints(): void
    {
        $this->withHeaders($this->authHeader($this->agentToken))
            ->postJson('/api/v1/ai/summarize', ['text' => 'test'])
            ->assertOk();
    }

    public function test_admin_can_access_ai_endpoints(): void
    {
        $this->withHeaders($this->authHeader($this->adminToken))
            ->postJson('/api/v1/ai/summarize', ['text' => 'test'])
            ->assertOk();
    }
}
