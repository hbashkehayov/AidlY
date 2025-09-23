<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpFoundation\Response;

class SupabaseAuthMiddleware
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();

        if (!$token) {
            return response()->json(['error' => 'Authorization token required'], 401);
        }

        try {
            // Validate token with Supabase
            $response = Http::withHeaders([
                'apikey' => config('services.supabase.anon_key'),
                'Authorization' => 'Bearer ' . $token,
            ])->get(config('services.supabase.url') . '/auth/v1/user');

            if (!$response->successful()) {
                return response()->json(['error' => 'Invalid token'], 401);
            }

            $userData = $response->json();
            
            // Add user data to request for use in controllers
            $request->merge(['supabase_user' => $userData]);

            return $next($request);
        } catch (\Exception $e) {
            return response()->json(['error' => 'Token validation failed'], 401);
        }
    }
}