<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;

class EmailQueueTest extends TestCase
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

    protected function seedEmailQueue(): void
    {
        Cache::put('email_queue', [
            'email-1' => [
                'id' => 'email-1',
                'to' => 'client1@example.com',
                'subject' => 'Ticket Update',
                'status' => 'pending',
                'created_at' => now()->subHour()->toIso8601String(),
            ],
            'email-2' => [
                'id' => 'email-2',
                'to' => 'client2@example.com',
                'subject' => 'Ticket Created',
                'status' => 'sent',
                'created_at' => now()->subMinutes(30)->toIso8601String(),
            ],
            'email-3' => [
                'id' => 'email-3',
                'to' => 'client3@example.com',
                'subject' => 'Failed Email',
                'status' => 'failed',
                'retry_count' => 2,
                'created_at' => now()->subMinutes(15)->toIso8601String(),
            ],
        ], now()->addDay());
    }

    public function test_can_list_email_queue(): void
    {
        $this->seedEmailQueue();

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/queue');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data',
                'meta' => ['current_page', 'per_page', 'total', 'last_page'],
            ]);

        $this->assertEquals(3, $response->json('meta.total'));
    }

    public function test_can_filter_queue_by_status(): void
    {
        $this->seedEmailQueue();

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/queue?status=pending');

        $response->assertStatus(200);
        $this->assertEquals(1, $response->json('meta.total'));
    }

    public function test_queue_pagination_works(): void
    {
        $queue = [];
        for ($i = 1; $i <= 25; $i++) {
            $queue["email-{$i}"] = [
                'id' => "email-{$i}",
                'to' => "client{$i}@example.com",
                'status' => 'pending',
            ];
        }
        Cache::put('email_queue', $queue, now()->addDay());

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/queue?per_page=10&page=2');

        $response->assertStatus(200);
        $this->assertCount(10, $response->json('data'));
        $this->assertEquals(2, $response->json('meta.current_page'));
    }

    public function test_can_get_queue_stats(): void
    {
        $this->seedEmailQueue();

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/queue/stats');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'total' => 3,
                    'pending' => 1,
                    'sent' => 1,
                    'failed' => 1,
                ],
            ]);
    }

    public function test_can_view_single_queue_item(): void
    {
        $this->seedEmailQueue();

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/queue/email-1');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => 'email-1',
                    'to' => 'client1@example.com',
                    'status' => 'pending',
                ],
            ]);
    }

    public function test_view_nonexistent_queue_item_returns_404(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->getJson('/api/v1/email/queue/nonexistent');

        $response->assertStatus(404)
            ->assertJson(['success' => false, 'message' => 'Queue item not found']);
    }

    public function test_can_retry_failed_email(): void
    {
        $this->seedEmailQueue();

        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/queue/email-3/retry');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'Retry scheduled',
            ]);

        // Verify the status was updated
        $queue = Cache::get('email_queue');
        $this->assertEquals('pending', $queue['email-3']['status']);
        $this->assertEquals(3, $queue['email-3']['retry_count']);
    }

    public function test_retry_nonexistent_email_returns_404(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->token}")
            ->postJson('/api/v1/email/queue/nonexistent/retry');

        $response->assertStatus(404);
    }

    public function test_unauthenticated_cannot_access_queue(): void
    {
        $response = $this->getJson('/api/v1/email/queue');

        $response->assertStatus(401);
    }
}
