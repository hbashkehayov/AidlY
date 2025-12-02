<?php

namespace Tests\Unit;

use App\Models\User;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class JwtServiceTest extends TestCase
{
    use RefreshDatabase;

    protected JwtService $jwtService;
    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->jwtService = new JwtService();
        $this->user = User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
            'role' => 'agent',
            'is_active' => true,
        ]);
    }

    public function test_generates_access_token(): void
    {
        $token = $this->jwtService->generateToken($this->user, false);

        $this->assertIsString($token);
        $this->assertNotEmpty($token);

        // JWT has 3 parts separated by dots
        $parts = explode('.', $token);
        $this->assertCount(3, $parts);
    }

    public function test_generates_refresh_token(): void
    {
        $refreshToken = $this->jwtService->generateToken($this->user, true);

        $this->assertIsString($refreshToken);
        $this->assertNotEmpty($refreshToken);
    }

    public function test_access_and_refresh_tokens_are_different(): void
    {
        $accessToken = $this->jwtService->generateToken($this->user, false);
        $refreshToken = $this->jwtService->generateToken($this->user, true);

        $this->assertNotEquals($accessToken, $refreshToken);
    }

    public function test_validates_valid_access_token(): void
    {
        $token = $this->jwtService->generateToken($this->user, false);
        $decoded = $this->jwtService->validateToken($token);

        $this->assertNotNull($decoded);
        $this->assertEquals($this->user->id, $decoded->sub);
        $this->assertEquals('access', $decoded->type);
        $this->assertEquals($this->user->email, $decoded->user->email);
        $this->assertEquals($this->user->name, $decoded->user->name);
        $this->assertEquals($this->user->role, $decoded->user->role);
    }

    public function test_validates_valid_refresh_token(): void
    {
        $token = $this->jwtService->generateToken($this->user, true);
        $decoded = $this->jwtService->validateToken($token);

        $this->assertNotNull($decoded);
        $this->assertEquals($this->user->id, $decoded->sub);
        $this->assertEquals('refresh', $decoded->type);
    }

    public function test_returns_null_for_invalid_token(): void
    {
        $decoded = $this->jwtService->validateToken('invalid.token.here');

        $this->assertNull($decoded);
    }

    public function test_returns_null_for_empty_token(): void
    {
        $decoded = $this->jwtService->validateToken('');

        $this->assertNull($decoded);
    }

    public function test_returns_null_for_tampered_token(): void
    {
        $token = $this->jwtService->generateToken($this->user, false);
        // Tamper with the token by modifying the signature portion significantly
        $parts = explode('.', $token);
        $parts[2] = strrev($parts[2]); // Reverse the signature
        $tamperedToken = implode('.', $parts);

        $decoded = $this->jwtService->validateToken($tamperedToken);

        $this->assertNull($decoded);
    }

    public function test_blacklists_token(): void
    {
        $token = $this->jwtService->generateToken($this->user, false);
        $decoded = $this->jwtService->validateToken($token);

        $this->jwtService->blacklistToken($decoded->jti, $decoded->exp);

        $this->assertTrue($this->jwtService->isTokenBlacklisted($decoded->jti));
    }

    public function test_blacklisted_token_fails_validation(): void
    {
        $token = $this->jwtService->generateToken($this->user, false);
        $decoded = $this->jwtService->validateToken($token);

        // Blacklist the token
        $this->jwtService->blacklistToken($decoded->jti, $decoded->exp);

        // Try to validate the blacklisted token
        $result = $this->jwtService->validateToken($token);

        $this->assertNull($result);
    }

    public function test_non_blacklisted_token_returns_false(): void
    {
        $this->assertFalse($this->jwtService->isTokenBlacklisted('non-existent-jti'));
    }

    public function test_refresh_token_returns_new_tokens(): void
    {
        $refreshToken = $this->jwtService->generateToken($this->user, true);

        $result = $this->jwtService->refreshToken($refreshToken);

        $this->assertNotNull($result);
        $this->assertArrayHasKey('access_token', $result);
        $this->assertArrayHasKey('refresh_token', $result);
        $this->assertArrayHasKey('token_type', $result);
        $this->assertArrayHasKey('expires_in', $result);
        $this->assertEquals('Bearer', $result['token_type']);
    }

    public function test_refresh_token_fails_with_access_token(): void
    {
        $accessToken = $this->jwtService->generateToken($this->user, false);

        $result = $this->jwtService->refreshToken($accessToken);

        $this->assertNull($result);
    }

    public function test_refresh_token_fails_for_inactive_user(): void
    {
        $this->user->update(['is_active' => false]);
        $refreshToken = $this->jwtService->generateToken($this->user, true);

        $result = $this->jwtService->refreshToken($refreshToken);

        $this->assertNull($result);
    }

    public function test_refresh_token_blacklists_old_token(): void
    {
        $refreshToken = $this->jwtService->generateToken($this->user, true);
        $decoded = $this->jwtService->validateToken($refreshToken);

        $this->jwtService->refreshToken($refreshToken);

        $this->assertTrue($this->jwtService->isTokenBlacklisted($decoded->jti));
    }

    public function test_get_user_from_token(): void
    {
        $token = $this->jwtService->generateToken($this->user, false);

        $user = $this->jwtService->getUserFromToken($token);

        $this->assertNotNull($user);
        $this->assertEquals($this->user->id, $user->id);
        $this->assertEquals($this->user->email, $user->email);
    }

    public function test_get_user_from_invalid_token_returns_null(): void
    {
        $user = $this->jwtService->getUserFromToken('invalid.token');

        $this->assertNull($user);
    }

    public function test_extract_token_from_bearer_header(): void
    {
        $expectedToken = 'mytoken123';

        $token = $this->jwtService->extractTokenFromHeader('Bearer mytoken123');

        $this->assertEquals($expectedToken, $token);
    }

    public function test_extract_token_from_bearer_header_case_insensitive(): void
    {
        $token = $this->jwtService->extractTokenFromHeader('bearer mytoken123');

        $this->assertEquals('mytoken123', $token);
    }

    public function test_extract_token_returns_null_for_empty_header(): void
    {
        $token = $this->jwtService->extractTokenFromHeader('');

        $this->assertNull($token);
    }

    public function test_extract_token_returns_null_for_null_header(): void
    {
        $token = $this->jwtService->extractTokenFromHeader(null);

        $this->assertNull($token);
    }

    public function test_extract_token_returns_null_for_non_bearer(): void
    {
        $token = $this->jwtService->extractTokenFromHeader('Basic abc123');

        $this->assertNull($token);
    }

    public function test_token_contains_correct_payload_structure(): void
    {
        $token = $this->jwtService->generateToken($this->user, false);
        $decoded = $this->jwtService->validateToken($token);

        // Check all required JWT claims exist
        $this->assertObjectHasProperty('iss', $decoded);
        $this->assertObjectHasProperty('sub', $decoded);
        $this->assertObjectHasProperty('iat', $decoded);
        $this->assertObjectHasProperty('exp', $decoded);
        $this->assertObjectHasProperty('nbf', $decoded);
        $this->assertObjectHasProperty('jti', $decoded);
        $this->assertObjectHasProperty('type', $decoded);
        $this->assertObjectHasProperty('user', $decoded);

        // Verify user data in payload
        $this->assertEquals($this->user->id, $decoded->user->id);
        $this->assertEquals($this->user->email, $decoded->user->email);
        $this->assertEquals($this->user->name, $decoded->user->name);
        $this->assertEquals($this->user->role, $decoded->user->role);
    }

    public function test_token_expiration_is_in_future(): void
    {
        $token = $this->jwtService->generateToken($this->user, false);
        $decoded = $this->jwtService->validateToken($token);

        $this->assertGreaterThan(time(), $decoded->exp);
    }

    public function test_refresh_token_has_longer_expiration_than_access(): void
    {
        $accessToken = $this->jwtService->generateToken($this->user, false);
        $refreshToken = $this->jwtService->generateToken($this->user, true);

        $accessDecoded = $this->jwtService->validateToken($accessToken);
        $refreshDecoded = $this->jwtService->validateToken($refreshToken);

        $this->assertGreaterThan($accessDecoded->exp, $refreshDecoded->exp);
    }
}
