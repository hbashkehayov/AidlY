#!/usr/bin/env php
<?php

require __DIR__.'/vendor/autoload.php';

$dotenv = Dotenv\Dotenv::createImmutable(__DIR__);
$dotenv->load();

echo "\n=== Testing Claude API Integration ===\n\n";

// Check configuration
$provider = $_ENV['AI_PROVIDER'] ?? 'not set';
$apiKey = $_ENV['AI_API_KEY'] ?? 'not set';
$model = $_ENV['AI_MODEL'] ?? 'not set';

echo "1. Configuration Check:\n";
echo "   Provider: $provider\n";
echo "   Model: $model\n";
echo "   API Key: " . (($apiKey !== 'not set' && $apiKey !== 'your-anthropic-api-key-here') ? 'Set (length: ' . strlen($apiKey) . ')' : 'NOT SET') . "\n\n";

if ($provider !== 'anthropic') {
    echo "❌ AI_PROVIDER is not set to 'anthropic'. Please update your .env file.\n";
    exit(1);
}

if ($apiKey === 'not set' || $apiKey === 'your-anthropic-api-key-here') {
    echo "❌ AI_API_KEY is not configured. Please add your Anthropic API key to the .env file.\n";
    echo "\nTo get an Anthropic API key:\n";
    echo "1. Visit https://console.anthropic.com/\n";
    echo "2. Sign up or log in\n";
    echo "3. Go to API Keys section\n";
    echo "4. Create a new API key\n";
    echo "5. Add it to your .env file as AI_API_KEY=your-actual-key\n\n";
    exit(1);
}

echo "2. Testing Claude API Connection:\n";

$testMessage = "Hello! Please respond with a simple greeting to confirm the API is working.";

$headers = [
    'x-api-key: ' . $apiKey,
    'Content-Type: application/json',
    'anthropic-version: 2023-06-01'
];

$data = [
    'model' => $model,
    'max_tokens' => 100,
    'temperature' => 0.7,
    'system' => 'You are a helpful AI assistant. Respond briefly.',
    'messages' => [
        ['role' => 'user', 'content' => $testMessage]
    ]
];

$ch = curl_init('https://api.anthropic.com/v1/messages');
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($httpCode === 200) {
    $result = json_decode($response, true);
    echo "   ✅ Successfully connected to Claude API\n";
    echo "   Response: " . ($result['content'][0]['text'] ?? 'No response text') . "\n\n";
    
    echo "3. Available Claude Models:\n";
    echo "   - claude-3-opus-20240229 (Most capable, higher cost)\n";
    echo "   - claude-3-sonnet-20240229 (Balanced performance)\n";
    echo "   - claude-3-haiku-20240307 (Fastest, most affordable)\n";
    echo "   - claude-2.1 (Previous generation)\n\n";
    
    echo "   Currently configured: $model\n\n";
    
    echo "=== Configuration Complete ===\n";
    echo "Your AI chatbot is now configured to use Claude!\n\n";
} else {
    echo "   ❌ Failed to connect to Claude API (HTTP $httpCode)\n";
    $error = json_decode($response, true);
    
    if (isset($error['error'])) {
        echo "   Error Type: " . ($error['error']['type'] ?? 'Unknown') . "\n";
        echo "   Error Message: " . ($error['error']['message'] ?? 'No message') . "\n\n";
        
        if (strpos($error['error']['message'] ?? '', 'authentication') !== false || 
            strpos($error['error']['message'] ?? '', 'API key') !== false) {
            echo "   This appears to be an authentication issue. Please check your API key.\n";
        }
    } else {
        echo "   Response: $response\n";
    }
    
    echo "\nTroubleshooting:\n";
    echo "1. Verify your API key is correct\n";
    echo "2. Check that your API key has not expired\n";
    echo "3. Ensure you have credits available in your Anthropic account\n";
    echo "4. Try using a different model (e.g., claude-3-haiku-20240307)\n\n";
}