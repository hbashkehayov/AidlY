<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Category;
use Illuminate\Foundation\Testing\RefreshDatabase;

class CategoryTest extends TestCase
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

    protected function createCategory(array $attributes = []): Category
    {
        return Category::create(array_merge([
            'name' => 'Test Category',
            'description' => 'Test category description',
            'is_active' => true,
        ], $attributes));
    }

    public function test_can_list_categories(): void
    {
        $this->createCategory(['name' => 'Category 1']);
        $this->createCategory(['name' => 'Category 2']);
        $this->createCategory(['name' => 'Category 3']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/categories');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
            ]);

        $this->assertCount(3, $response->json('data'));
    }

    public function test_admin_can_create_category(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/categories', [
                'name' => 'New Category',
                'description' => 'A new category description',
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'New Category',
                    'description' => 'A new category description',
                ],
            ]);

        $this->assertDatabaseHas('categories', [
            'name' => 'New Category',
        ]);
    }

    public function test_agent_cannot_create_category(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->postJson('/api/v1/categories', [
                'name' => 'New Category',
                'description' => 'Test description',
            ]);

        $response->assertStatus(403);
    }

    public function test_can_view_single_category(): void
    {
        $category = $this->createCategory();

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson("/api/v1/categories/{$category->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $category->id,
                    'name' => $category->name,
                ],
            ]);
    }

    public function test_admin_can_update_category(): void
    {
        $category = $this->createCategory(['name' => 'Original Name']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->putJson("/api/v1/categories/{$category->id}", [
                'name' => 'Updated Name',
                'description' => 'Updated description',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Updated Name',
                ],
            ]);
    }

    public function test_agent_cannot_update_category(): void
    {
        $category = $this->createCategory();

        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->putJson("/api/v1/categories/{$category->id}", [
                'name' => 'Hacked Name',
            ]);

        $response->assertStatus(403);
    }

    public function test_admin_can_delete_category(): void
    {
        $category = $this->createCategory(['is_active' => true]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->deleteJson("/api/v1/categories/{$category->id}");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Delete just deactivates the category
        $this->assertDatabaseHas('categories', [
            'id' => $category->id,
            'is_active' => false,
        ]);
    }

    public function test_agent_cannot_delete_category(): void
    {
        $category = $this->createCategory();

        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->deleteJson("/api/v1/categories/{$category->id}");

        $response->assertStatus(403);
    }

    public function test_can_create_subcategory(): void
    {
        $parent = $this->createCategory(['name' => 'Parent Category']);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/categories', [
                'name' => 'Child Category',
                'parent_id' => $parent->id,
            ]);

        $response->assertStatus(201);

        $this->assertDatabaseHas('categories', [
            'name' => 'Child Category',
            'parent_id' => $parent->id,
        ]);
    }

    public function test_can_get_category_tree(): void
    {
        $parent = $this->createCategory(['name' => 'Parent']);
        $child1 = Category::create([
            'name' => 'Child 1',
            'parent_id' => $parent->id,
            'is_active' => true,
        ]);
        $child2 = Category::create([
            'name' => 'Child 2',
            'parent_id' => $parent->id,
            'is_active' => true,
        ]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/categories/tree');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data',
            ]);
    }

    public function test_validation_requires_name(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->postJson('/api/v1/categories', [
                'description' => 'Some description',
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['name']);
    }

    public function test_category_sort_order(): void
    {
        $this->createCategory(['name' => 'Category A', 'sort_order' => 3]);
        $this->createCategory(['name' => 'Category B', 'sort_order' => 1]);
        $this->createCategory(['name' => 'Category C', 'sort_order' => 2]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson('/api/v1/categories');

        $response->assertStatus(200);

        $data = $response->json('data');
        // Should be ordered by sort_order
        $this->assertEquals('Category B', $data[0]['name']);
        $this->assertEquals('Category C', $data[1]['name']);
        $this->assertEquals('Category A', $data[2]['name']);
    }

    public function test_inactive_categories_filtered(): void
    {
        $this->createCategory(['name' => 'Active 1', 'is_active' => true]);
        $this->createCategory(['name' => 'Active 2', 'is_active' => true]);
        $this->createCategory(['name' => 'Inactive', 'is_active' => false]);

        $response = $this->withHeader('Authorization', "Bearer {$this->agentToken}")
            ->getJson('/api/v1/categories');

        $response->assertStatus(200);
        // Agents should only see active categories
        $this->assertCount(2, $response->json('data'));
    }

    public function test_admin_can_view_inactive_category_by_id(): void
    {
        $category = $this->createCategory(['name' => 'Inactive', 'is_active' => false]);

        $response = $this->withHeader('Authorization', "Bearer {$this->adminToken}")
            ->getJson("/api/v1/categories/{$category->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Inactive',
                    'is_active' => false,
                ],
            ]);
    }

    public function test_unauthenticated_cannot_access_categories(): void
    {
        $response = $this->getJson('/api/v1/categories');

        $response->assertStatus(401);
    }
}
