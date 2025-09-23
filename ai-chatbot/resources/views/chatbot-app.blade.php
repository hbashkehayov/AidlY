<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    
    <!-- Supabase Configuration -->
    <meta name="supabase-url" content="{{ env('VITE_SUPABASE_URL', env('SUPABASE_URL')) }}">
    <meta name="supabase-anon-key" content="{{ env('VITE_SUPABASE_ANON_KEY', env('SUPABASE_ANON_KEY')) }}">
    
    <title>AI Chatbot - Real-time Chat</title>
    
    <!-- Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    
    <!-- Vite Assets -->
    @vite(['resources/css/app.css', 'resources/js/app.js'])
    
    <!-- Tailwind CSS (as fallback) -->
    <script src="https://cdn.tailwindcss.com"></script>
    
    <style>
        body {
            font-family: 'Inter', sans-serif;
        }
    </style>
</head>
<body class="antialiased">
    <!-- App will be mounted here by JavaScript -->
    <noscript>
        <div class="min-h-screen flex items-center justify-center bg-gray-50">
            <div class="text-center">
                <h1 class="text-2xl font-bold text-gray-900 mb-2">JavaScript Required</h1>
                <p class="text-gray-600">Please enable JavaScript to use the AI Chatbot application.</p>
            </div>
        </div>
    </noscript>
</body>
</html>