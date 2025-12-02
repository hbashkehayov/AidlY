<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use App\Services\JwtService;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

class JwtMiddleware
{
    protected JwtService $jwtService;

    public function __construct(JwtService $jwtService)
    {
        $this->jwtService = $jwtService;
    }

    public function handle(Request $request, Closure $next): Response
    {
        $token = $this->jwtService->extractTokenFromHeader($request->header('Authorization'));

        if (!$token) {
            return response()->json([
                'success' => false,
                'message' => 'Token not provided'
            ], 401);
        }

        $decoded = $this->jwtService->validateToken($token);

        if (!$decoded) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid or expired token'
            ], 401);
        }

        // Only allow access tokens (not refresh tokens) for API requests
        if ($decoded->type !== 'access') {
            return response()->json([
                'success' => false,
                'message' => 'Invalid token type'
            ], 401);
        }

        $userId = $decoded->user->id ?? null;

        // Check for inactivity timeout
        if ($userId && $this->isSessionExpiredDueToInactivity($userId)) {
            // Blacklist the current token to force re-login
            $this->jwtService->blacklistToken($decoded->jti, $decoded->exp);

            Log::info('Session expired due to inactivity', ['user_id' => $userId]);

            return response()->json([
                'success' => false,
                'message' => 'Session expired due to inactivity. Please log in again.',
                'code' => 'SESSION_INACTIVE'
            ], 401);
        }

        // Store user info in request for controllers
        $request->attributes->set('auth_user', (array) $decoded->user);
        $request->attributes->set('jwt_payload', $decoded);

        // Track user activity (updates last_active_at)
        $this->trackUserActivity($userId);

        return $next($request);
    }

    /**
     * Check if the user's session has expired due to inactivity.
     */
    protected function isSessionExpiredDueToInactivity(string $userId): bool
    {
        $inactivityTimeout = config('jwt.inactivity_timeout', 15);

        // If timeout is 0 or negative, inactivity check is disabled
        if ($inactivityTimeout <= 0) {
            return false;
        }

        // Check cache first for performance (avoids DB query on every request)
        $cacheKey = "user_last_active_{$userId}";
        $lastActiveAt = Cache::get($cacheKey);

        if (!$lastActiveAt) {
            // Cache miss - fetch from database
            $user = User::select('last_active_at')->find($userId);

            if (!$user || !$user->last_active_at) {
                // First request or no activity recorded - allow access
                return false;
            }

            $lastActiveAt = $user->last_active_at;

            // Cache the value for 1 minute to reduce DB queries
            Cache::put($cacheKey, $lastActiveAt, 60);
        }

        // Calculate minutes since last activity
        $lastActiveCarbon = $lastActiveAt instanceof \Carbon\Carbon
            ? $lastActiveAt
            : \Carbon\Carbon::parse($lastActiveAt);

        $minutesSinceLastActivity = now()->diffInMinutes($lastActiveCarbon);

        return $minutesSinceLastActivity >= $inactivityTimeout;
    }

    /**
     * Update user's last_active_at timestamp (throttled to reduce DB writes)
     */
    protected function trackUserActivity(?string $userId): void
    {
        if (!$userId) {
            return;
        }

        $activityCacheKey = "user_activity_{$userId}";
        $lastActiveCacheKey = "user_last_active_{$userId}";

        // Only update if not updated in the last minute
        if (!Cache::has($activityCacheKey)) {
            $now = now();
            User::where('id', $userId)->update(['last_active_at' => $now]);

            // Update both caches
            Cache::put($activityCacheKey, true, 60); // Throttle flag for 60 seconds
            Cache::put($lastActiveCacheKey, $now, 60); // Cache the timestamp
        }
    }
}
