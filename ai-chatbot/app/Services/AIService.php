<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class AIService
{
    protected $provider;
    protected $apiKey;
    protected $apiUrl;

    public function __construct()
    {
        $this->provider = config('services.ai.provider', 'openai');
        $this->apiKey = config('services.ai.api_key');
        $this->setApiUrl();
    }

    protected function setApiUrl()
    {
        switch ($this->provider) {
            case 'openai':
                $this->apiUrl = 'https://api.openai.com/v1/chat/completions';
                break;
            case 'anthropic':
                $this->apiUrl = 'https://api.anthropic.com/v1/messages';
                break;
            case 'local':
                $this->apiUrl = config('services.ai.local_url', 'http://localhost:11434/api/chat');
                break;
            default:
                $this->apiUrl = 'https://api.openai.com/v1/chat/completions';
        }
    }

    public function generateResponse(string $message, array $conversationHistory = [])
    {
        switch ($this->provider) {
            case 'openai':
                return $this->callOpenAI($message, $conversationHistory);
            case 'anthropic':
                return $this->callAnthropic($message, $conversationHistory);
            case 'local':
                return $this->callLocalLLM($message, $conversationHistory);
            default:
                return $this->callOpenAI($message, $conversationHistory);
        }
    }

    protected function callOpenAI(string $message, array $conversationHistory = [])
    {
        $messages = $this->formatMessagesForOpenAI($message, $conversationHistory);

        $response = Http::withHeaders([
            'Authorization' => 'Bearer ' . $this->apiKey,
            'Content-Type' => 'application/json',
        ])->post($this->apiUrl, [
            'model' => config('services.ai.model', 'gpt-3.5-turbo'),
            'messages' => $messages,
            'max_tokens' => (int) config('services.ai.max_tokens', 1000),
            'temperature' => (float) config('services.ai.temperature', 0.7),
        ]);

        if ($response->successful()) {
            $data = $response->json();
            return $data['choices'][0]['message']['content'] ?? 'Sorry, I could not generate a response.';
        }

        throw new \Exception('OpenAI API call failed: ' . $response->body());
    }

    protected function callAnthropic(string $message, array $conversationHistory = [])
    {
        $messages = $this->formatMessagesForAnthropic($message, $conversationHistory);

        $response = Http::withHeaders([
            'x-api-key' => $this->apiKey,
            'Content-Type' => 'application/json',
            'anthropic-version' => '2023-06-01',
        ])->post($this->apiUrl, [
            'model' => config('services.ai.model', 'claude-3-haiku-20240307'),
            'max_tokens' => (int) config('services.ai.max_tokens', 1000),
            'temperature' => (float) config('services.ai.temperature', 0.7),
            'system' => 'You are a helpful AI assistant. Provide clear, concise, and helpful responses.',
            'messages' => $messages,
        ]);

        if ($response->successful()) {
            $data = $response->json();
            return $data['content'][0]['text'] ?? 'Sorry, I could not generate a response.';
        }

        throw new \Exception('Anthropic API call failed: ' . $response->body());
    }

    protected function callLocalLLM(string $message, array $conversationHistory = [])
    {
        $messages = $this->formatMessagesForLocal($message, $conversationHistory);

        $response = Http::post($this->apiUrl, [
            'model' => config('services.ai.model', 'llama2'),
            'messages' => $messages,
            'stream' => false,
        ]);

        if ($response->successful()) {
            $data = $response->json();
            return $data['message']['content'] ?? 'Sorry, I could not generate a response.';
        }

        throw new \Exception('Local LLM API call failed: ' . $response->body());
    }

    protected function formatMessagesForOpenAI(string $message, array $conversationHistory = [])
    {
        $messages = [
            ['role' => 'system', 'content' => 'You are a helpful AI assistant.']
        ];

        foreach ($conversationHistory as $msg) {
            // Handle both 'message' and 'content' field names
            $messageContent = $msg['message'] ?? $msg['content'] ?? '';
            $messages[] = [
                'role' => $msg['role'] === 'user' ? 'user' : 'assistant',
                'content' => $messageContent
            ];
        }

        $messages[] = ['role' => 'user', 'content' => $message];

        return $messages;
    }

    protected function formatMessagesForAnthropic(string $message, array $conversationHistory = [])
    {
        $messages = [];

        // Add conversation history
        foreach ($conversationHistory as $msg) {
            $role = $msg['role'] === 'user' ? 'user' : 'assistant';
            // Handle both 'message' and 'content' field names
            $messageContent = $msg['message'] ?? $msg['content'] ?? '';
            $content = is_string($messageContent) ? $messageContent : (string)$messageContent;
            
            $messages[] = [
                'role' => $role,
                'content' => $content
            ];
        }

        // Add the current user message
        $messages[] = ['role' => 'user', 'content' => $message];

        // Ensure messages alternate between user and assistant
        // Claude requires proper message alternation
        $cleanedMessages = [];
        $lastRole = null;
        
        foreach ($messages as $msg) {
            // Skip if same role appears consecutively (merge content instead)
            if ($lastRole === $msg['role'] && !empty($cleanedMessages)) {
                $cleanedMessages[count($cleanedMessages) - 1]['content'] .= "\n\n" . $msg['content'];
            } else {
                $cleanedMessages[] = $msg;
                $lastRole = $msg['role'];
            }
        }

        // Ensure first message is from user
        if (!empty($cleanedMessages) && $cleanedMessages[0]['role'] !== 'user') {
            array_unshift($cleanedMessages, ['role' => 'user', 'content' => 'Hello']);
        }

        // Ensure last message is from user
        if (!empty($cleanedMessages) && end($cleanedMessages)['role'] !== 'user') {
            $cleanedMessages[] = ['role' => 'user', 'content' => 'Please continue'];
        }

        return $cleanedMessages;
    }

    protected function formatMessagesForLocal(string $message, array $conversationHistory = [])
    {
        return $this->formatMessagesForOpenAI($message, $conversationHistory);
    }
}