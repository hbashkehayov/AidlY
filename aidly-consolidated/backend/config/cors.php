<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Configure your CORS settings here. These settings determine what
    | cross-origin operations may execute in web browsers.
    |
    */

    // Paths that should have CORS headers applied
    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    // Allowed HTTP methods
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    // Allowed origins - in production, replace with your actual frontend domain(s)
    'allowed_origins' => array_filter([
        env('FRONTEND_URL', 'http://localhost:3000'),
        env('FRONTEND_URL_ALT', 'http://localhost:3001'),
        // Add production domains via environment variables
        env('CORS_ALLOWED_ORIGIN_1'),
        env('CORS_ALLOWED_ORIGIN_2'),
    ]),

    // Patterns for allowed origins (regex)
    'allowed_origins_patterns' => [
        // Example: Allow all subdomains of your domain
        // '#^https://.*\.yourdomain\.com$#',
    ],

    // Allowed request headers
    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'X-Requested-With',
        'X-CSRF-TOKEN',
        'X-Socket-Id',
    ],

    // Headers exposed to the browser
    'exposed_headers' => [
        'X-RateLimit-Limit',
        'X-RateLimit-Remaining',
        'X-RateLimit-Reset',
    ],

    // Maximum age for preflight request caching (in seconds)
    'max_age' => 86400, // 24 hours

    // Whether to include credentials (cookies, authorization headers)
    'supports_credentials' => true,

];
