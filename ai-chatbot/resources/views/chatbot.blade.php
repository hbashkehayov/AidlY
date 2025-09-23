<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>AI Chatbot</title>
        @vite(['resources/css/app.css', 'resources/js/app.js'])
        <script src="https://cdn.tailwindcss.com"></script>
    </head>
    <body class="bg-gray-100 font-sans antialiased">
        <div class="min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
            <div class="max-w-2xl w-full space-y-8">
                <div class="text-center">
                    <h1 class="text-3xl font-bold text-gray-900 mb-2">AI Chatbot</h1>
                    <p class="text-gray-600">Start a conversation with our AI assistant</p>
                </div>

                <div class="bg-white shadow-lg rounded-lg overflow-hidden">
                    <!-- Chat Messages Container -->
                    <div id="chat-messages" class="h-96 overflow-y-auto p-6 space-y-4 border-b">
                        <div class="text-center text-gray-500 text-sm">
                            Start a conversation by typing a message below
                        </div>
                    </div>

                    <!-- Chat Input -->
                    <div class="p-4 bg-gray-50">
                        <form id="chat-form" class="flex space-x-2">
                            <input 
                                type="text" 
                                id="message-input" 
                                class="flex-1 border border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500" 
                                placeholder="Type your message..."
                                maxlength="1000"
                            >
                            <button 
                                type="submit" 
                                id="send-button"
                                class="bg-blue-500 hover:bg-blue-600 text-white font-medium py-2 px-6 rounded-lg transition-colors"
                            >
                                Send
                            </button>
                        </form>
                    </div>
                </div>

                <!-- Status Messages -->
                <div id="status-message" class="text-center text-sm hidden"></div>
            </div>
        </div>

        <script>
            class Chatbot {
                constructor() {
                    this.sessionId = this.generateSessionId();
                    this.messagesContainer = document.getElementById('chat-messages');
                    this.messageInput = document.getElementById('message-input');
                    this.sendButton = document.getElementById('send-button');
                    this.statusMessage = document.getElementById('status-message');
                    
                    this.initEventListeners();
                    this.clearInitialMessage();
                }

                generateSessionId() {
                    return 'chat_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
                }

                initEventListeners() {
                    document.getElementById('chat-form').addEventListener('submit', (e) => {
                        e.preventDefault();
                        this.sendMessage();
                    });

                    this.messageInput.addEventListener('keypress', (e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            this.sendMessage();
                        }
                    });
                }

                clearInitialMessage() {
                    // Clear the initial message when user starts typing
                    this.messageInput.addEventListener('focus', () => {
                        if (this.messagesContainer.children.length === 1 && 
                            this.messagesContainer.firstElementChild.classList.contains('text-center')) {
                            this.messagesContainer.innerHTML = '';
                        }
                    }, { once: true });
                }

                async sendMessage() {
                    const message = this.messageInput.value.trim();
                    if (!message) return;

                    // Disable input while processing
                    this.setLoading(true);

                    // Add user message to chat
                    this.addMessage(message, 'user');
                    this.messageInput.value = '';

                    try {
                        const response = await fetch('/api/chat', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || ''
                            },
                            body: JSON.stringify({
                                message: message,
                                session_id: this.sessionId
                            })
                        });

                        const data = await response.json();

                        if (data.success) {
                            this.addMessage(data.response, 'assistant');
                            this.sessionId = data.session_id;
                        } else {
                            this.showStatus('Error: ' + data.error, 'error');
                        }
                    } catch (error) {
                        console.error('Chat error:', error);
                        this.showStatus('Connection error. Please try again.', 'error');
                    } finally {
                        this.setLoading(false);
                    }
                }

                addMessage(message, role) {
                    const messageDiv = document.createElement('div');
                    messageDiv.className = `flex ${role === 'user' ? 'justify-end' : 'justify-start'}`;
                    
                    const messageBubble = document.createElement('div');
                    messageBubble.className = `max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                        role === 'user' 
                            ? 'bg-blue-500 text-white' 
                            : 'bg-gray-200 text-gray-800'
                    }`;
                    messageBubble.textContent = message;
                    
                    messageDiv.appendChild(messageBubble);
                    this.messagesContainer.appendChild(messageDiv);
                    
                    // Scroll to bottom
                    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
                }

                setLoading(loading) {
                    this.sendButton.disabled = loading;
                    this.messageInput.disabled = loading;
                    this.sendButton.textContent = loading ? 'Sending...' : 'Send';
                }

                showStatus(message, type = 'info') {
                    this.statusMessage.textContent = message;
                    this.statusMessage.className = `text-center text-sm ${
                        type === 'error' ? 'text-red-600' : 'text-blue-600'
                    }`;
                    this.statusMessage.classList.remove('hidden');
                    
                    setTimeout(() => {
                        this.statusMessage.classList.add('hidden');
                    }, 5000);
                }
            }

            // Initialize chatbot when DOM is loaded
            document.addEventListener('DOMContentLoaded', () => {
                new Chatbot();
            });
        </script>
    </body>
</html>