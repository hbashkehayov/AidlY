<?php

namespace App\Http\Controllers\AI;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Services\AI\GeminiProvider;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Cache;

class AiController extends Controller
{
    protected string $apiKey;
    protected string $apiUrl;
    protected ?GeminiProvider $geminiProvider = null;

    public function __construct()
    {
        $this->apiKey = config('services.openai.api_key', '');
        $this->apiUrl = config('services.openai.api_url', 'https://api.openai.com/v1');

        // Initialize Gemini provider if enabled
        if (GeminiProvider::isEnabled()) {
            $this->geminiProvider = new GeminiProvider();
        }
    }

    public function summarize(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'text' => 'required|string',
            'subject' => 'nullable|string',
            'ticket_id' => 'nullable|uuid|exists:tickets,id',
            'include_key_points' => 'nullable|boolean',
            'include_action_items' => 'nullable|boolean',
            'include_sentiment' => 'nullable|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            // Use Gemini provider if available
            if ($this->geminiProvider) {
                $result = $this->geminiProvider->summarize([
                    'text' => $request->text,
                    'subject' => $request->subject,
                    'include_key_points' => $request->get('include_key_points', true),
                    'include_action_items' => $request->get('include_action_items', true),
                    'include_sentiment' => $request->get('include_sentiment', true),
                ]);

                return response()->json(['success' => true, 'data' => $result]);
            }

            // Fallback to OpenAI or mock
            $content = $request->text;
            if ($request->subject) {
                $content = "Subject: {$request->subject}\n\n{$content}";
            }

            $summary = $this->callAI('summarize', $content);

            $data = ['summary' => $summary];

            // Add optional fields if requested
            if ($request->get('include_key_points')) {
                $data['key_points'] = ['Customer experiencing an issue', 'Requires follow-up'];
            }
            if ($request->get('include_action_items')) {
                $data['action_items'] = ['Investigate issue', 'Follow up with customer'];
            }
            if ($request->get('include_sentiment')) {
                $data['customer_sentiment'] = 'neutral';
                $data['urgency_indicator'] = 'medium';
            }

            return response()->json(['success' => true, 'data' => $data]);
        } catch (\Exception $e) {
            Log::error('AI summarize failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'AI service unavailable'], 503);
        }
    }

    public function categorize(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'subject' => 'required|string',
            'description' => 'required|string',
            'categories' => 'nullable|array',
            'ticket_id' => 'nullable|uuid|exists:tickets,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            // Use Gemini provider if available
            if ($this->geminiProvider) {
                $result = $this->geminiProvider->categorizeTicket([
                    'subject' => $request->subject,
                    'description' => $request->description,
                    'categories' => $request->categories ?? [],
                ]);

                return response()->json(['success' => true, 'data' => $result]);
            }

            // Fallback to OpenAI or mock
            $content = "{$request->subject}\n\n{$request->description}";
            $result = $this->callAI('categorize', $content);
            $category = is_array($result) ? ($result[0] ?? 'General') : $result;

            return response()->json(['success' => true, 'data' => [
                'category' => $category,
                'confidence' => 0.85,
            ]]);
        } catch (\Exception $e) {
            Log::error('AI categorize failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'AI service unavailable'], 503);
        }
    }

    public function prioritize(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'subject' => 'required|string',
            'description' => 'required|string',
            'ticket_id' => 'nullable|uuid|exists:tickets,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            // Use Gemini provider if available
            if ($this->geminiProvider) {
                $result = $this->geminiProvider->prioritizeTicket([
                    'subject' => $request->subject,
                    'description' => $request->description,
                ]);

                return response()->json(['success' => true, 'data' => $result]);
            }

            // Fallback to OpenAI or mock
            $content = "{$request->subject}\n\n{$request->description}";
            $result = $this->callAI('prioritize', $content);
            return response()->json(['success' => true, 'data' => [
                'priority' => $result['priority'] ?? 'medium',
                'confidence' => $result['confidence'] ?? 0.75,
            ]]);
        } catch (\Exception $e) {
            Log::error('AI prioritize failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'AI service unavailable'], 503);
        }
    }

    public function suggestResponse(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'ticket_id' => 'required|uuid|exists:tickets,id',
            'ticket' => 'nullable|array',
            'ticket.subject' => 'nullable|string',
            'ticket.description' => 'nullable|string',
            'context' => 'nullable|array',
            'tone' => 'nullable|string|in:formal,friendly,professional',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        // Use ticket data from request or fetch from database
        $ticketData = $request->get('ticket', []);
        $tone = $request->get('tone', 'professional');

        if (empty($ticketData['subject']) && empty($ticketData['description'])) {
            $ticket = Ticket::with('comments', 'client')->find($request->ticket_id);
            $ticketData = [
                'subject' => $ticket->subject,
                'description' => $this->buildTicketContent($ticket),
            ];
        }

        try {
            // Use Gemini provider if available
            if ($this->geminiProvider) {
                $result = $this->geminiProvider->suggestResponse([
                    'ticket' => $ticketData,
                    'context' => ['tone' => $tone],
                ]);

                return response()->json(['success' => true, 'data' => $result]);
            }

            // Fallback to OpenAI or mock
            $content = "Subject: " . ($ticketData['subject'] ?? '') . "\n\n" . ($ticketData['description'] ?? '');
            $suggestion = $this->callAI('suggest_response', $content, ['tone' => $tone]);
            return response()->json(['success' => true, 'data' => [
                'suggestion' => $suggestion,
                'confidence' => 0.82,
            ]]);
        } catch (\Exception $e) {
            Log::error('AI suggest response failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'AI service unavailable'], 503);
        }
    }

    public function analyzeSentiment(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'text' => 'required|string',
            'ticket_id' => 'nullable|uuid|exists:tickets,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        try {
            // Use Gemini provider if available
            if ($this->geminiProvider) {
                $result = $this->geminiProvider->analyzeSentiment([
                    'text' => $request->text,
                ]);

                return response()->json(['success' => true, 'data' => $result]);
            }

            // Fallback to OpenAI or mock
            $result = $this->callAI('sentiment', $request->text);
            return response()->json(['success' => true, 'data' => [
                'sentiment' => $result['sentiment'] ?? 'neutral',
                'score' => $result['score'] ?? 0.5,
            ]]);
        } catch (\Exception $e) {
            Log::error('AI sentiment analysis failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'AI service unavailable'], 503);
        }
    }

    public function autoWrite(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'prompt' => 'nullable|string|max:2000',
            'ticket_id' => 'nullable|uuid|exists:tickets,id',
            'context' => 'nullable|string|max:5000',
            'type' => 'nullable|string|in:reply,note,summary,email',
            'tone' => 'nullable|string|in:formal,friendly,professional,empathetic',
            'length' => 'nullable|string|in:short,medium,long',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        // Build prompt from ticket if ticket_id provided
        $prompt = $request->prompt;
        if (!$prompt && $request->ticket_id) {
            $ticket = Ticket::with('comments', 'client')->find($request->ticket_id);
            if ($ticket) {
                $prompt = "Write a professional support response for this ticket:\n\n" . $this->buildTicketContent($ticket);
            }
        }

        if (!$prompt) {
            return response()->json(['success' => false, 'errors' => ['prompt' => ['Either prompt or ticket_id is required']]], 422);
        }

        $context = $request->get('context', '');
        $type = $request->get('type', 'reply');
        $tone = $request->get('tone', 'professional');

        try {
            // Use Gemini provider if available
            if ($this->geminiProvider) {
                $result = $this->geminiProvider->autoWrite([
                    'prompt' => $prompt,
                    'context' => $context,
                    'type' => $type,
                    'tone' => $tone,
                ]);

                return response()->json([
                    'success' => true,
                    'data' => [
                        'text' => $result['content'] ?? $result['text'] ?? '',
                        'source' => 'gemini',
                    ]
                ]);
            }

            // Fallback to OpenAI or mock
            $generated = $this->callAI('auto_write', $prompt, [
                'context' => $context,
                'type' => $type,
                'tone' => $tone,
            ]);

            return response()->json([
                'success' => true,
                'data' => [
                    'text' => $generated,
                    'source' => empty($this->apiKey) ? 'fallback' : 'openai',
                ]
            ]);
        } catch (\Exception $e) {
            Log::error('AI auto-write failed', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => 'AI service unavailable'], 503);
        }
    }

    protected function buildTicketContent(Ticket $ticket): string
    {
        $content = "Subject: {$ticket->subject}\n";
        $content .= "Description: {$ticket->description}\n\n";

        if ($ticket->comments && $ticket->comments->count() > 0) {
            $content .= "Conversation:\n";
            foreach ($ticket->comments as $comment) {
                $author = $comment->user_id ? 'Agent' : 'Client';
                $content .= "[{$author}]: {$comment->content}\n";
            }
        }

        return $content;
    }

    protected function callAI(string $task, string $content, array $options = []): mixed
    {
        // Check if AI service is configured
        if (empty($this->apiKey)) {
            // Return mock responses for development/testing
            return $this->getMockResponse($task, $content, $options);
        }

        $prompts = [
            'summarize' => "Please summarize the following support ticket conversation concisely:\n\n{$content}",
            'categorize' => "Analyze the following support ticket and suggest appropriate categories (return as JSON array):\n\n{$content}",
            'prioritize' => "Analyze the following support ticket and determine its priority (urgent, high, medium, low). Return JSON with priority, confidence (0-1), and reasoning:\n\n{$content}",
            'suggest_response' => "Suggest a {$options['tone']} response to the following support ticket:\n\n{$content}",
            'sentiment' => "Analyze the sentiment of the following text. Return JSON with sentiment (positive, negative, neutral), score (-1 to 1), and emotions array:\n\n{$content}",
            'auto_write' => "Write a {$options['tone']} {$options['type']} based on: {$content}" . ($options['context'] ? "\n\nContext: {$options['context']}" : ''),
        ];

        $prompt = $prompts[$task] ?? $content;

        try {
            $response = Http::withHeaders([
                'Authorization' => "Bearer {$this->apiKey}",
                'Content-Type' => 'application/json',
            ])->timeout(30)->post("{$this->apiUrl}/chat/completions", [
                'model' => config('services.openai.model', 'gpt-3.5-turbo'),
                'messages' => [
                    ['role' => 'system', 'content' => 'You are a helpful customer support AI assistant.'],
                    ['role' => 'user', 'content' => $prompt],
                ],
                'max_tokens' => 1000,
                'temperature' => 0.7,
            ]);

            if ($response->successful()) {
                $result = $response->json()['choices'][0]['message']['content'] ?? '';

                // Try to parse JSON responses
                if (in_array($task, ['categorize', 'prioritize', 'sentiment'])) {
                    $decoded = json_decode($result, true);
                    return $decoded ?: $result;
                }

                return $result;
            }

            throw new \Exception('AI API request failed: ' . $response->body());
        } catch (\Exception $e) {
            Log::warning('AI API call failed, using mock response', ['error' => $e->getMessage()]);
            return $this->getMockResponse($task, $content, $options);
        }
    }

    protected function getMockResponse(string $task, string $content, array $options = []): mixed
    {
        switch ($task) {
            case 'summarize':
                return "This ticket discusses a customer issue that requires attention. The customer has provided details about their problem and is awaiting resolution.";

            case 'categorize':
                return ['Technical Support', 'Account Issues'];

            case 'prioritize':
                return [
                    'priority' => 'medium',
                    'confidence' => 0.75,
                    'reasoning' => 'Based on the content, this appears to be a standard support request without urgent indicators.',
                ];

            case 'suggest_response':
                $tone = $options['tone'] ?? 'professional';
                return "Thank you for contacting our support team. We understand your concern and are working to resolve this issue. Our team will follow up with you shortly with more details.";

            case 'sentiment':
                return [
                    'sentiment' => 'neutral',
                    'score' => 0.1,
                    'emotions' => ['concern', 'expectation'],
                ];

            case 'auto_write':
                $type = $options['type'] ?? 'reply';
                return "Thank you for reaching out. I've reviewed your request and wanted to follow up with you. Please let me know if you have any questions or need additional assistance.";

            default:
                return "AI response not available";
        }
    }
}
