<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\ChatbotController;

Route::get('/', function () {
    return view('chatbot-app');
});

Route::get('/simple', function () {
    return view('chatbot');
});

Route::get('/test-supabase', function () {
    return view('test-supabase');
});

Route::get('/diagnose', function () {
    return view('diagnose');
});

// API Routes for Chatbot
Route::prefix('api')->group(function () {
    // Public routes (no authentication required)
    Route::post('/chat', [ChatbotController::class, 'sendMessage']);
    Route::post('/chat/send', [ChatbotController::class, 'sendMessage']);
    Route::get('/chat/{conversationId}', [ChatbotController::class, 'getConversation']);
    
    // Protected routes (require Supabase authentication)
    Route::middleware('supabase.auth')->group(function () {
        Route::get('/chat/user/conversations', [ChatbotController::class, 'getUserConversations']);
        Route::delete('/chat/{conversationId}', [ChatbotController::class, 'deleteConversation']);
    });
});