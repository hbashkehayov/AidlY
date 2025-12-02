<?php

namespace App\Services;

use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Firebase\JWT\ExpiredException;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Exception;

class JwtService
{
    private string $secret;
    private string $algo;
    private int $ttl;
    private int $refreshTtl;

    public function __construct()
    {
        $this->secret = config('jwt.secret');
        $this->algo = config('jwt.algo', 'HS256');
        $this->ttl = config('jwt.ttl', 60);
        $this->refreshTtl = config('jwt.refresh_ttl', 20160);
    }

    public function generateToken(User $user, bool $isRefreshToken = false): string
    {
        $now = time();
        $ttl = $isRefreshToken ? $this->refreshTtl : $this->ttl;

        $payload = [
            'iss' => config('app.url'),
            'sub' => $user->id,
            'iat' => $now,
            'exp' => $now + ($ttl * 60),
            'nbf' => $now,
            'jti' => uniqid('', true),
            'type' => $isRefreshToken ? 'refresh' : 'access',
            'user' => [
                'id' => $user->id,
                'email' => $user->email,
                'name' => $user->name,
                'role' => $user->role,
            ]
        ];

        return JWT::encode($payload, $this->secret, $this->algo);
    }

    public function validateToken(string $token): ?object
    {
        try {
            $decoded = JWT::decode($token, new Key($this->secret, $this->algo));

            if ($this->isTokenBlacklisted($decoded->jti)) {
                return null;
            }

            return $decoded;
        } catch (ExpiredException $e) {
            return null;
        } catch (Exception $e) {
            return null;
        }
    }

    public function refreshToken(string $refreshToken): ?array
    {
        $decoded = $this->validateToken($refreshToken);

        if (!$decoded || $decoded->type !== 'refresh') {
            return null;
        }

        $user = User::find($decoded->sub);

        if (!$user || !$user->is_active) {
            return null;
        }

        $this->blacklistToken($decoded->jti, $decoded->exp);

        return [
            'access_token' => $this->generateToken($user, false),
            'refresh_token' => $this->generateToken($user, true),
            'token_type' => 'Bearer',
            'expires_in' => $this->ttl * 60
        ];
    }

    public function blacklistToken(string $jti, int $exp): void
    {
        $ttl = $exp - time();
        if ($ttl > 0) {
            Cache::put("blacklist_token:{$jti}", true, $ttl);
        }
    }

    public function isTokenBlacklisted(string $jti): bool
    {
        return Cache::has("blacklist_token:{$jti}");
    }

    public function getUserFromToken(string $token): ?User
    {
        $decoded = $this->validateToken($token);
        return $decoded ? User::find($decoded->sub) : null;
    }

    public function extractTokenFromHeader(?string $authHeader): ?string
    {
        if (empty($authHeader)) {
            return null;
        }

        if (preg_match('/Bearer\s+(.*)$/i', $authHeader, $matches)) {
            return $matches[1];
        }

        return null;
    }
}
