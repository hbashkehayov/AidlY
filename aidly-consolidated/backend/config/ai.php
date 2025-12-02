<?php

return [
    /*
    |--------------------------------------------------------------------------
    | AI Service Configuration
    |--------------------------------------------------------------------------
    */

    'default_provider' => env('AI_DEFAULT_PROVIDER', 'gemini'),

    'providers' => [
        'gemini' => [
            'enabled' => env('GEMINI_ENABLED', false),
            'api_key' => env('GEMINI_API_KEY'),
            'base_url' => env('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com'),
            'models' => [
                'default' => env('GEMINI_MODEL', 'gemini-pro'),
            ],
            'timeout' => env('GEMINI_TIMEOUT', 30),
        ],

        'openai' => [
            'enabled' => env('OPENAI_ENABLED', false),
            'api_key' => env('OPENAI_API_KEY'),
            'organization' => env('OPENAI_ORGANIZATION'),
            'base_url' => env('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
            'models' => [
                'categorization' => env('OPENAI_MODEL_CATEGORIZATION', 'gpt-3.5-turbo'),
                'prioritization' => env('OPENAI_MODEL_PRIORITIZATION', 'gpt-3.5-turbo'),
                'response_suggestion' => env('OPENAI_MODEL_RESPONSE', 'gpt-4'),
                'sentiment' => env('OPENAI_MODEL_SENTIMENT', 'gpt-3.5-turbo'),
                'summarization' => env('OPENAI_MODEL_SUMMARIZATION', 'gpt-3.5-turbo'),
            ],
            'timeout' => env('OPENAI_TIMEOUT', 30),
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Feature Flags
    |--------------------------------------------------------------------------
    */

    'features' => [
        'summarization' => env('AI_FEATURE_SUMMARIZATION', false),
        'auto_categorization' => env('AI_FEATURE_AUTO_CATEGORIZATION', false),
        'auto_prioritization' => env('AI_FEATURE_AUTO_PRIORITIZATION', false),
        'response_suggestions' => env('AI_FEATURE_RESPONSE_SUGGESTIONS', false),
        'sentiment_analysis' => env('AI_FEATURE_SENTIMENT_ANALYSIS', false),
    ],

    /*
    |--------------------------------------------------------------------------
    | Processing Configuration
    |--------------------------------------------------------------------------
    */

    'processing' => [
        'max_retries' => env('AI_MAX_RETRIES', 3),
        'retry_delay' => env('AI_RETRY_DELAY', 60),
        'cache_ttl' => env('AI_CACHE_TTL', 3600),
        'rate_limit' => env('AI_RATE_LIMIT', 100),
    ],
];
