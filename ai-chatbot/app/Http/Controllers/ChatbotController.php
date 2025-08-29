<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Services\SupabaseService;
use App\Services\AIService;
use App\Models\ChatMessage;
use Illuminate\Http\JsonResponse;

class ChatbotController extends Controller
{
    protected $supabase;
    protected $aiService;

    public function __construct(SupabaseService $supabase, AIService $aiService)
    {
        $this->supabase = $supabase;
        $this->aiService = $aiService;
    }

    /**
     * Send a message to the chatbot and get response
     * POST /api/chat/send
     */
    public function sendMessage(Request $request): JsonResponse
    {
        $request->validate([
            'message' => 'required|string|max:1000',
            'conversation_id' => 'nullable|string|max:255'
        ]);

        $message = $request->input('message');
        $conversationId = $request->input('conversation_id') ?? uniqid('conv_');
        $userId = $request->input('supabase_user.id') ?? null;

        try {
            // Get conversation history for context
            $historyResponse = ChatMessage::getConversation($conversationId);
            $conversationHistory = $historyResponse->successful() ? $historyResponse->json() : [];

            // Store user message in Supabase
            $userMessage = [
                'session_id' => $conversationId,
                'content' => $message,
                'message' => $message, // Include both for compatibility
                'role' => 'user',
                'user_id' => $userId,
                'created_at' => now()->toISOString(),
            ];

            ChatMessage::createMessage($userMessage);

            // Generate AI response with conversation context
            $aiResponse = $this->aiService->generateResponse($message, $conversationHistory);

            // Store AI response in Supabase
            $aiMessage = [
                'session_id' => $conversationId,
                'content' => $aiResponse,
                'message' => $aiResponse, // Include both for compatibility
                'role' => 'assistant',
                'user_id' => $userId,
                'created_at' => now()->toISOString(),
            ];

            ChatMessage::createMessage($aiMessage);

            return response()->json([
                'success' => true,
                'message' => $aiResponse,
                'conversation_id' => $conversationId,
                'timestamp' => now()->toISOString(),
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'error' => 'Failed to process message',
                'details' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get conversation history
     * GET /api/chat/{conversationId}
     */
    public function getConversation(string $conversationId): JsonResponse
    {
        try {
            $response = ChatMessage::getConversation($conversationId);

            if ($response->successful()) {
                $messages = $response->json();
                
                return response()->json([
                    'success' => true,
                    'conversation_id' => $conversationId,
                    'messages' => $messages,
                    'message_count' => count($messages),
                ]);
            }

            return response()->json([
                'success' => false,
                'error' => 'Failed to fetch conversation history'
            ], 500);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'error' => 'Failed to fetch conversation history',
                'details' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get all conversations for authenticated user
     * GET /api/chat/user/conversations
     */
    public function getUserConversations(Request $request): JsonResponse
    {
        $userId = $request->input('supabase_user.id');

        if (!$userId) {
            return response()->json([
                'success' => false,
                'error' => 'User ID not found in request'
            ], 400);
        }

        try {
            $response = ChatMessage::getUserConversations($userId);

            if ($response->successful()) {
                return response()->json([
                    'success' => true,
                    'conversations' => $response->json()
                ]);
            }

            return response()->json([
                'success' => false,
                'error' => 'Failed to fetch user conversations'
            ], 500);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'error' => 'Failed to fetch user conversations',
                'details' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Delete a conversation
     * DELETE /api/chat/{conversationId}
     */
    public function deleteConversation(Request $request, string $conversationId): JsonResponse
    {
        $userId = $request->input('supabase_user.id');

        if (!$userId) {
            return response()->json([
                'success' => false,
                'error' => 'User ID not found in request'
            ], 400);
        }

        try {
            $response = $this->supabase->delete('chat_messages', [
                'session_id' => "eq.{$conversationId}",
                'user_id' => "eq.{$userId}"
            ]);

            if ($response->successful()) {
                return response()->json([
                    'success' => true,
                    'message' => 'Conversation deleted successfully'
                ]);
            }

            return response()->json([
                'success' => false,
                'error' => 'Failed to delete conversation'
            ], 500);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'error' => 'Failed to delete conversation',
                'details' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }
}