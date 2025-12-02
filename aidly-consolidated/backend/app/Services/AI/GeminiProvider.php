<?php

namespace App\Services\AI;

use GuzzleHttp\Client;
use GuzzleHttp\Exception\RequestException;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Cache;

class GeminiProvider
{
    protected Client $client;
    protected string $apiKey;
    protected array $config;
    protected string $model;

    public function __construct()
    {
        $this->config = config('ai.providers.gemini');
        $this->apiKey = $this->config['api_key'];
        $this->model = $this->config['models']['default'] ?? 'gemini-pro';

        $this->client = new Client([
            'base_uri' => $this->config['base_url'],
            'timeout' => $this->config['timeout'] ?? 30,
            'headers' => [
                'Content-Type' => 'application/json',
            ]
        ]);
    }

    /**
     * Summarize ticket with context card generation
     */
    public function summarize(array $data): array
    {
        try {
            $text = $data['text'] ?? $data['conversation'] ?? '';
            $ticketSubject = $data['subject'] ?? '';
            $includeKeyPoints = $data['include_key_points'] ?? true;
            $includeActionItems = $data['include_action_items'] ?? true;
            $includeSentiment = $data['include_sentiment'] ?? true;

            $prompt = "You are an AI assistant specialized in summarizing customer support tickets. ";
            $prompt .= "Analyze the following ticket and provide a comprehensive context summary card.\n\n";

            if ($ticketSubject) {
                $prompt .= "Subject: $ticketSubject\n\n";
            }

            $prompt .= "Ticket Content:\n$text\n\n";

            $prompt .= "Please provide a response in the following JSON format:\n";
            $prompt .= "{\n";
            $prompt .= "  \"summary\": \"A concise 2-3 sentence summary of the main issue\",\n";

            if ($includeKeyPoints) {
                $prompt .= "  \"key_points\": [\"key point 1\", \"key point 2\", \"key point 3\"],\n";
            }

            if ($includeActionItems) {
                $prompt .= "  \"action_items\": [\"action item 1\", \"action item 2\"],\n";
            }

            if ($includeSentiment) {
                $prompt .= "  \"customer_sentiment\": \"positive/neutral/negative/frustrated\",\n";
            }

            $prompt .= "  \"urgency_indicator\": \"low/medium/high/critical\",\n";
            $prompt .= "  \"suggested_category\": \"suggested category for this ticket\"\n";
            $prompt .= "}\n\n";
            $prompt .= "Respond ONLY with valid JSON, no additional text.";

            $response = $this->generateContent($prompt);
            $parsedResponse = $this->parseJsonResponse($response);

            return [
                'summary' => $parsedResponse['summary'] ?? $response,
                'key_points' => $parsedResponse['key_points'] ?? [],
                'action_items' => $parsedResponse['action_items'] ?? [],
                'customer_sentiment' => $parsedResponse['customer_sentiment'] ?? 'neutral',
                'urgency_indicator' => $parsedResponse['urgency_indicator'] ?? 'medium',
                'suggested_category' => $parsedResponse['suggested_category'] ?? null,
                'model' => $this->model,
                'provider' => 'gemini'
            ];

        } catch (\Exception $e) {
            Log::error('Gemini summarization failed', ['error' => $e->getMessage()]);
            throw $e;
        }
    }

    /**
     * Categorize a support ticket
     */
    public function categorizeTicket(array $data): array
    {
        try {
            $subject = $data['subject'] ?? '';
            $description = $data['description'] ?? '';
            $categories = $data['categories'] ?? [];

            $prompt = "You are a customer support categorization assistant. Analyze the following ticket and assign the most appropriate category.\n\n";
            $prompt .= "Subject: $subject\n";
            $prompt .= "Description: $description\n";

            if (!empty($categories)) {
                $prompt .= "\nAvailable categories: " . implode(', ', $categories);
            }

            $prompt .= "\n\nRespond with just the category name.";

            $response = $this->generateContent($prompt);

            return [
                'category' => trim($response),
                'confidence' => 0.85,
                'model' => $this->model,
                'provider' => 'gemini'
            ];

        } catch (\Exception $e) {
            Log::error('Gemini categorization failed', ['error' => $e->getMessage()]);
            throw $e;
        }
    }

    /**
     * Prioritize a support ticket
     */
    public function prioritizeTicket(array $data): array
    {
        try {
            $subject = $data['subject'] ?? '';
            $description = $data['description'] ?? '';

            $prompt = "You are a customer support prioritization assistant. Analyze the following ticket and determine its priority level.\n\n";
            $prompt .= "Subject: $subject\n";
            $prompt .= "Description: $description\n";
            $prompt .= "\nPriority levels: low, medium, high, urgent\n";
            $prompt .= "\nRespond with just one word: the priority level.";

            $response = strtolower(trim($this->generateContent($prompt)));

            $validPriorities = ['low', 'medium', 'high', 'urgent'];
            $priority = in_array($response, $validPriorities) ? $response : 'medium';

            return [
                'priority' => $priority,
                'confidence' => 0.85,
                'model' => $this->model,
                'provider' => 'gemini'
            ];

        } catch (\Exception $e) {
            Log::error('Gemini prioritization failed', ['error' => $e->getMessage()]);
            throw $e;
        }
    }

    /**
     * Suggest a response for a ticket
     */
    public function suggestResponse(array $data): array
    {
        try {
            $ticket = $data['ticket'] ?? [];
            $context = $data['context'] ?? [];

            $prompt = "You are a helpful customer support assistant. Generate a professional, empathetic response for this customer support ticket.\n\n";
            $prompt .= "Subject: " . ($ticket['subject'] ?? '') . "\n";
            $prompt .= "Description: " . ($ticket['description'] ?? $ticket['context'] ?? '') . "\n";

            if (!empty($context)) {
                if (isset($context['tone'])) {
                    $prompt .= "\nTone: " . $context['tone'];
                }
                if (isset($context['length'])) {
                    $prompt .= "\nLength: " . $context['length'];
                }
            }

            $prompt .= "\n\nProvide a helpful, professional response.";

            $response = $this->generateContent($prompt);

            return [
                'suggestion' => $response,
                'confidence' => 0.85,
                'model' => $this->model,
                'provider' => 'gemini'
            ];

        } catch (\Exception $e) {
            Log::error('Gemini response suggestion failed', ['error' => $e->getMessage()]);
            throw $e;
        }
    }

    /**
     * Analyze sentiment of customer message
     */
    public function analyzeSentiment(array $data): array
    {
        try {
            $text = $data['text'] ?? $data['message'] ?? '';

            $prompt = "Analyze the sentiment of the following customer message. Classify it as: positive, neutral, negative, or critical.\n\n";
            $prompt .= "Message: \"$text\"\n\n";
            $prompt .= "Respond with a JSON object containing 'sentiment' (one of: positive, neutral, negative, critical) and 'score' (0.0 to 1.0 confidence).";

            $response = $this->generateContent($prompt);

            $sentiment = 'neutral';
            $score = 0.5;

            $lowerResponse = strtolower($response);
            if (strpos($lowerResponse, 'positive') !== false) {
                $sentiment = 'positive';
                $score = 0.8;
            } elseif (strpos($lowerResponse, 'negative') !== false) {
                $sentiment = 'negative';
                $score = 0.7;
            } elseif (strpos($lowerResponse, 'critical') !== false) {
                $sentiment = 'critical';
                $score = 0.9;
            }

            return [
                'sentiment' => $sentiment,
                'score' => $score,
                'model' => $this->model,
                'provider' => 'gemini'
            ];

        } catch (\Exception $e) {
            Log::error('Gemini sentiment analysis failed', ['error' => $e->getMessage()]);
            throw $e;
        }
    }

    /**
     * Generate content using Gemini API
     */
    protected function generateContent(string $prompt): string
    {
        try {
            $endpoint = "/v1/models/{$this->model}:generateContent";
            $url = $endpoint . '?key=' . $this->apiKey;

            $response = $this->client->post($url, [
                'json' => [
                    'contents' => [
                        [
                            'parts' => [
                                ['text' => $prompt]
                            ]
                        ]
                    ],
                    'generationConfig' => [
                        'temperature' => 0.7,
                        'topK' => 40,
                        'topP' => 0.95,
                        'maxOutputTokens' => 1024,
                    ],
                    'safetySettings' => [
                        [
                            'category' => 'HARM_CATEGORY_HARASSMENT',
                            'threshold' => 'BLOCK_MEDIUM_AND_ABOVE'
                        ],
                        [
                            'category' => 'HARM_CATEGORY_HATE_SPEECH',
                            'threshold' => 'BLOCK_MEDIUM_AND_ABOVE'
                        ],
                        [
                            'category' => 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
                            'threshold' => 'BLOCK_MEDIUM_AND_ABOVE'
                        ],
                        [
                            'category' => 'HARM_CATEGORY_DANGEROUS_CONTENT',
                            'threshold' => 'BLOCK_MEDIUM_AND_ABOVE'
                        ]
                    ]
                ]
            ]);

            $body = json_decode($response->getBody()->getContents(), true);

            if (isset($body['candidates'][0]['content']['parts'][0]['text'])) {
                return $body['candidates'][0]['content']['parts'][0]['text'];
            }

            throw new \Exception('Invalid response format from Gemini API');

        } catch (RequestException $e) {
            $response = $e->getResponse();
            $body = $response ? $response->getBody()->getContents() : null;

            Log::error('Gemini API request failed', [
                'error' => $e->getMessage(),
                'response' => $body
            ]);

            throw new \Exception('Gemini API error: ' . ($body ?? $e->getMessage()));
        }
    }

    /**
     * Parse JSON response from Gemini
     */
    protected function parseJsonResponse(string $response): array
    {
        $response = trim($response);

        // Remove markdown code blocks if present
        if (preg_match('/```json\s*([\s\S]*?)\s*```/', $response, $matches)) {
            $response = $matches[1];
        } elseif (preg_match('/```\s*([\s\S]*?)\s*```/', $response, $matches)) {
            $response = $matches[1];
        }

        $decoded = json_decode($response, true);

        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            return $decoded;
        }

        return [];
    }

    /**
     * Auto-write content based on prompt
     */
    public function autoWrite(array $data): array
    {
        try {
            $userPrompt = $data['prompt'] ?? '';
            $context = $data['context'] ?? '';
            $type = $data['type'] ?? 'reply';
            $tone = $data['tone'] ?? 'professional';

            $prompt = "You are a customer support assistant. Write a {$tone} {$type} based on the following request:\n\n";
            $prompt .= "Request: $userPrompt\n";

            if ($context) {
                $prompt .= "\nContext: $context\n";
            }

            $prompt .= "\nProvide a well-structured, helpful response.";

            $response = $this->generateContent($prompt);

            return [
                'content' => $response,
                'model' => $this->model,
                'provider' => 'gemini'
            ];

        } catch (\Exception $e) {
            Log::error('Gemini auto-write failed', ['error' => $e->getMessage()]);
            throw $e;
        }
    }

    /**
     * Check if Gemini is enabled and configured
     */
    public static function isEnabled(): bool
    {
        return config('ai.providers.gemini.enabled', false)
            && !empty(config('ai.providers.gemini.api_key'));
    }
}
