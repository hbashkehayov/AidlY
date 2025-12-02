<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureRateLimiting();
    }

    /**
     * Configure rate limiters for the application.
     */
    protected function configureRateLimiting(): void
    {
        // In testing, use very high limits to avoid interfering with tests
        $isTesting = app()->environment('testing');
        $multiplier = $isTesting ? 1000 : 1;

        // Default API rate limit: 60 requests per minute per user/IP
        RateLimiter::for('api', function (Request $request) use ($multiplier) {
            $user = $request->attributes->get('auth_user');
            $key = $user ? 'user:' . $user['id'] : 'ip:' . $request->ip();

            return Limit::perMinute(60 * $multiplier)->by($key);
        });

        // Strict limit for authentication endpoints: 5 attempts per minute
        RateLimiter::for('auth', function (Request $request) use ($multiplier) {
            return Limit::perMinute(5 * $multiplier)->by($request->ip());
        });

        // Public endpoints: 10 requests per minute per IP
        RateLimiter::for('public', function (Request $request) use ($multiplier) {
            return Limit::perMinute(10 * $multiplier)->by($request->ip());
        });

        // AI endpoints: 20 requests per minute (expensive operations)
        RateLimiter::for('ai', function (Request $request) use ($multiplier) {
            $user = $request->attributes->get('auth_user');
            $key = $user ? 'user:' . $user['id'] : 'ip:' . $request->ip();

            return Limit::perMinute(20 * $multiplier)->by($key);
        });

        // File uploads: 30 per hour
        RateLimiter::for('uploads', function (Request $request) use ($multiplier) {
            $user = $request->attributes->get('auth_user');
            $key = $user ? 'user:' . $user['id'] : 'ip:' . $request->ip();

            return Limit::perHour(30 * $multiplier)->by($key);
        });
    }
}
