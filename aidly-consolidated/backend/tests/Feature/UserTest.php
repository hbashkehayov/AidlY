<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

class UserTest extends TestCase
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

    public function test_admin_can_list_users(): void
    {
        User::factory()->count(5)->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/users');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
                'meta',
            ]);

        // Should have admin + agent + 5 factory users = 7
        $this->assertCount(7, $response->json('data'));
    }

    public function test_agent_can_list_users(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->getJson('/api/v1/users');

        $response->assertStatus(200);
    }

    public function test_admin_can_create_user(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/users', [
                'name' => 'New Agent',
                'email' => 'newagent@example.com',
                'password' => 'password123',
                'password_confirmation' => 'password123',
                'role' => 'agent',
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'New Agent',
                    'email' => 'newagent@example.com',
                    'role' => 'agent',
                ],
            ]);

        $this->assertDatabaseHas('users', [
            'email' => 'newagent@example.com',
        ]);
    }

    public function test_agent_cannot_create_user(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->postJson('/api/v1/users', [
                'name' => 'New Agent',
                'email' => 'newagent@example.com',
                'password' => 'password123',
                'password_confirmation' => 'password123',
                'role' => 'agent',
            ]);

        $response->assertStatus(403);
    }

    public function test_can_view_single_user(): void
    {
        $user = User::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson("/api/v1/users/{$user->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $user->id,
                    'email' => $user->email,
                ],
            ]);
    }

    public function test_admin_can_update_user(): void
    {
        $user = User::factory()->create(['name' => 'Original Name']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->putJson("/api/v1/users/{$user->id}", [
                'name' => 'Updated Name',
                'role' => 'supervisor',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Updated Name',
                    'role' => 'supervisor',
                ],
            ]);
    }

    public function test_agent_cannot_update_other_users(): void
    {
        $user = User::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->putJson("/api/v1/users/{$user->id}", [
                'name' => 'Hacked Name',
            ]);

        $response->assertStatus(403);
    }

    public function test_admin_can_delete_user(): void
    {
        $user = User::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->deleteJson("/api/v1/users/{$user->id}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_agent_cannot_delete_users(): void
    {
        $user = User::factory()->create();

        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->deleteJson("/api/v1/users/{$user->id}");

        $response->assertStatus(403);
    }

    public function test_admin_can_activate_user(): void
    {
        $user = User::factory()->create(['is_active' => false]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson("/api/v1/users/{$user->id}/activate");

        $response->assertStatus(200);

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'is_active' => true,
        ]);
    }

    public function test_admin_can_deactivate_user(): void
    {
        $user = User::factory()->create(['is_active' => true]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson("/api/v1/users/{$user->id}/deactivate");

        $response->assertStatus(200);

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'is_active' => false,
        ]);
    }

    public function test_can_get_assignable_users(): void
    {
        // Create active agents
        User::factory()->count(3)->create([
            'role' => 'agent',
            'is_active' => true,
        ]);

        // Create inactive agent (should not be assignable)
        User::factory()->create([
            'role' => 'agent',
            'is_active' => false,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/users/assignable');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
            ]);

        // Should include admin + active agent + 3 factory agents = 5
        $this->assertCount(5, $response->json('data'));
    }

    public function test_cannot_create_user_with_duplicate_email(): void
    {
        User::factory()->create(['email' => 'existing@example.com']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/users', [
                'name' => 'New User',
                'email' => 'existing@example.com',
                'password' => 'password123',
                'password_confirmation' => 'password123',
                'role' => 'agent',
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['email']);
    }

    public function test_admin_cannot_delete_themselves(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->deleteJson("/api/v1/users/{$this->admin->id}");

        // Should either return 400/403 or succeed but prevent deletion
        $this->assertDatabaseHas('users', ['id' => $this->admin->id]);
    }

    public function test_role_validation(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/users', [
                'name' => 'New User',
                'email' => 'newuser@example.com',
                'password' => 'password123',
                'password_confirmation' => 'password123',
                'role' => 'invalid_role',
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['role']);
    }

    public function test_unauthenticated_cannot_access_users(): void
    {
        $response = $this->getJson('/api/v1/users');

        $response->assertStatus(401);
    }

    public function test_user_search(): void
    {
        User::factory()->create(['name' => 'John Smith', 'email' => 'john@example.com']);
        User::factory()->create(['name' => 'Jane Doe', 'email' => 'jane@example.com']);
        User::factory()->create(['name' => 'Bob Johnson', 'email' => 'bob@example.com']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/users?search=john');

        $response->assertStatus(200);
        // Should find "John Smith" and "Bob Johnson"
        $this->assertCount(2, $response->json('data'));
    }

    public function test_user_filter_by_role(): void
    {
        User::factory()->count(3)->create(['role' => 'agent']);
        User::factory()->count(2)->create(['role' => 'supervisor']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/users?role=supervisor');

        $response->assertStatus(200);
        $this->assertCount(2, $response->json('data'));
    }
}
