import './bootstrap';
import Auth from './components/Auth.js';
import Chat from './components/Chat.js';

class ChatbotApp {
    constructor() {
        this.auth = new Auth();
        this.chat = null;
        this.authModal = null;
        this.isMobile = window.innerWidth < 768;
        this.sidebarOpen = !this.isMobile;
    }

    async init() {
        await this.auth.init();
        this.setupDOM();
        this.setupEventListeners();
        
        this.auth.onAuthStateChange((user) => {
            if (user) {
                this.onUserSignedIn(user);
            } else {
                this.onUserSignedOut();
            }
        });

        if (this.auth.getUser()) {
            this.onUserSignedIn(this.auth.getUser());
        } else {
            this.showAuthModal();
        }
    }

    setupDOM() {
        document.body.innerHTML = `
            ${this.auth.renderAuthModal()}
            
            <div class="h-screen flex bg-gray-50">
                <!-- Sidebar -->
                <div id="sidebar" class="sidebar ${this.sidebarOpen ? '' : 'sidebar-hidden'} bg-white border-r border-gray-200 flex flex-col">
                    <!-- Sidebar Header -->
                    <div class="p-4 border-b border-gray-200">
                        <div class="flex items-center justify-between">
                            <h1 class="text-xl font-bold text-gray-900">AI Chatbot</h1>
                            <button id="sidebar-toggle-close" class="md:hidden text-gray-500 hover:text-gray-700">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                                </svg>
                            </button>
                        </div>
                        <button id="new-conversation-btn" class="w-full mt-4 bg-blue-500 hover:bg-blue-600 text-white font-medium py-2 px-4 rounded-lg transition-colors">
                            New Conversation
                        </button>
                    </div>
                    
                    <!-- Conversations List -->
                    <div id="conversations-container" class="flex-1 overflow-y-auto p-4">
                        <div class="text-gray-500 text-center">Loading conversations...</div>
                    </div>
                    
                    <!-- User Info -->
                    <div id="user-info" class="p-4 border-t border-gray-200">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center">
                                <div class="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white font-medium">
                                    <span id="user-initial">?</span>
                                </div>
                                <span id="user-email" class="ml-2 text-sm text-gray-700 truncate max-w-[150px]">Not signed in</span>
                            </div>
                            <button id="sign-out-btn" class="text-gray-500 hover:text-gray-700 hidden">
                                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path>
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>
                
                <!-- Main Chat Area -->
                <div class="flex-1 flex flex-col">
                    <!-- Chat Header -->
                    <div class="bg-white border-b border-gray-200 px-4 py-3">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center">
                                <button id="sidebar-toggle-open" class="md:hidden mr-3 text-gray-500 hover:text-gray-700">
                                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path>
                                    </svg>
                                </button>
                                <h2 id="conversation-title" class="text-lg font-semibold text-gray-900">Select or start a conversation</h2>
                            </div>
                            <div id="typing-indicator" class="text-sm text-gray-500 hidden">
                                AI is typing...
                            </div>
                        </div>
                    </div>
                    
                    <!-- Messages Container -->
                    <div id="chat-messages" class="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
                        <div id="welcome-message" class="text-center text-gray-500 mt-20">
                            <svg class="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"></path>
                            </svg>
                            <h3 class="text-xl font-medium mb-2">Welcome to AI Chatbot</h3>
                            <p class="text-sm">Sign in to start a conversation</p>
                        </div>
                    </div>
                    
                    <!-- Input Area -->
                    <div id="input-area" class="bg-white border-t border-gray-200 p-4 hidden">
                        <form id="chat-form" class="flex gap-2">
                            <input 
                                type="text" 
                                id="message-input" 
                                class="flex-1 border border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent" 
                                placeholder="Type your message..."
                                maxlength="1000"
                                disabled
                            >
                            <button 
                                type="submit" 
                                id="send-button"
                                class="bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 text-white font-medium py-2 px-6 rounded-lg transition-colors disabled:cursor-not-allowed"
                                disabled
                            >
                                Send
                            </button>
                        </form>
                    </div>
                </div>
            </div>
            
            <!-- Mobile Overlay -->
            <div id="mobile-overlay" class="fixed inset-0 bg-black bg-opacity-50 z-40 hidden md:hidden"></div>
        `;

        this.authModal = this.auth.initAuthModal();
    }

    setupEventListeners() {
        // Sidebar toggles
        document.getElementById('sidebar-toggle-open')?.addEventListener('click', () => {
            this.toggleSidebar(true);
        });

        document.getElementById('sidebar-toggle-close')?.addEventListener('click', () => {
            this.toggleSidebar(false);
        });

        document.getElementById('mobile-overlay')?.addEventListener('click', () => {
            this.toggleSidebar(false);
        });

        // New conversation button
        document.getElementById('new-conversation-btn')?.addEventListener('click', async () => {
            if (!this.chat) return;
            
            const conversation = await this.chat.createConversation();
            if (conversation) {
                await this.chat.selectConversation(conversation.id);
                this.renderConversations();
                this.chat.renderAllMessages();
                this.updateConversationTitle(conversation.title);
                
                if (this.isMobile) {
                    this.toggleSidebar(false);
                }
            }
        });

        // Sign out button
        document.getElementById('sign-out-btn')?.addEventListener('click', async () => {
            await this.auth.signOut();
        });

        // Chat form
        document.getElementById('chat-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.sendMessage();
        });

        // Window resize handler
        window.addEventListener('resize', () => {
            const wasMobile = this.isMobile;
            this.isMobile = window.innerWidth < 768;
            
            if (wasMobile && !this.isMobile) {
                this.toggleSidebar(true);
            } else if (!wasMobile && this.isMobile) {
                this.toggleSidebar(false);
            }
        });
    }

    toggleSidebar(open) {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('mobile-overlay');
        
        this.sidebarOpen = open;
        
        if (open) {
            sidebar?.classList.remove('sidebar-hidden');
            if (this.isMobile) {
                overlay?.classList.remove('hidden');
            }
        } else {
            sidebar?.classList.add('sidebar-hidden');
            overlay?.classList.add('hidden');
        }
    }

    async onUserSignedIn(user) {
        // Update UI
        document.getElementById('user-email').textContent = user.email;
        document.getElementById('user-initial').textContent = user.email[0].toUpperCase();
        document.getElementById('sign-out-btn')?.classList.remove('hidden');
        document.getElementById('input-area')?.classList.remove('hidden');
        document.getElementById('message-input')?.removeAttribute('disabled');
        document.getElementById('send-button')?.removeAttribute('disabled');
        
        // Hide welcome message
        document.getElementById('welcome-message')?.classList.add('hidden');
        
        // Initialize chat
        this.chat = new Chat(this.auth);
        await this.chat.init();
        
        // Render conversations
        this.renderConversations();
        
        // If no conversations, create one
        if (this.chat.conversations.length === 0) {
            const conversation = await this.chat.createConversation();
            if (conversation) {
                await this.chat.selectConversation(conversation.id);
                this.renderConversations();
            }
        }
        
        // Render messages for current conversation
        if (this.chat.currentConversationId) {
            this.chat.renderAllMessages();
            const currentConv = this.chat.conversations.find(c => c.id === this.chat.currentConversationId);
            if (currentConv) {
                this.updateConversationTitle(currentConv.title);
            }
        }
    }

    onUserSignedOut() {
        // Clean up chat
        if (this.chat) {
            this.chat.destroy();
            this.chat = null;
        }
        
        // Update UI
        document.getElementById('user-email').textContent = 'Not signed in';
        document.getElementById('user-initial').textContent = '?';
        document.getElementById('sign-out-btn')?.classList.add('hidden');
        document.getElementById('input-area')?.classList.add('hidden');
        document.getElementById('conversations-container').innerHTML = '<div class="text-gray-500 text-center">Sign in to view conversations</div>';
        document.getElementById('chat-messages').innerHTML = `
            <div id="welcome-message" class="text-center text-gray-500 mt-20">
                <svg class="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"></path>
                </svg>
                <h3 class="text-xl font-medium mb-2">Welcome to AI Chatbot</h3>
                <p class="text-sm">Sign in to start a conversation</p>
            </div>
        `;
        this.updateConversationTitle('Select or start a conversation');
        
        // Show auth modal
        this.showAuthModal();
    }

    showAuthModal() {
        this.authModal?.show();
    }

    renderConversations() {
        const container = document.getElementById('conversations-container');
        container.innerHTML = this.chat.renderConversationsList();
        
        // Add click handlers to conversation items
        container.querySelectorAll('.conversation-item').forEach(item => {
            item.addEventListener('click', async () => {
                const conversationId = item.dataset.conversationId;
                await this.chat.selectConversation(conversationId);
                this.chat.renderAllMessages();
                
                // Update active state
                container.querySelectorAll('.conversation-item').forEach(i => {
                    i.classList.remove('bg-gray-100');
                });
                item.classList.add('bg-gray-100');
                
                // Update title
                const conversation = this.chat.conversations.find(c => c.id === conversationId);
                if (conversation) {
                    this.updateConversationTitle(conversation.title);
                }
                
                // Close sidebar on mobile
                if (this.isMobile) {
                    this.toggleSidebar(false);
                }
            });
        });
    }

    updateConversationTitle(title) {
        document.getElementById('conversation-title').textContent = title;
    }

    async sendMessage() {
        const input = document.getElementById('message-input');
        const message = input.value.trim();
        
        if (!message || !this.chat) return;
        
        // Disable input while sending
        input.disabled = true;
        document.getElementById('send-button').disabled = true;
        document.getElementById('typing-indicator')?.classList.remove('hidden');
        
        // Clear input
        input.value = '';
        
        // Send message
        await this.chat.sendMessage(message);
        
        // Re-enable input
        input.disabled = false;
        document.getElementById('send-button').disabled = false;
        document.getElementById('typing-indicator')?.classList.add('hidden');
        input.focus();
    }
}

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    const app = new ChatbotApp();
    app.init();
});

// Add CSS styles
const style = document.createElement('style');
style.textContent = `
    .sidebar {
        width: 320px;
        transition: transform 0.3s ease-in-out;
    }
    
    @media (max-width: 767px) {
        .sidebar {
            position: fixed;
            left: 0;
            top: 0;
            bottom: 0;
            z-index: 50;
            transform: translateX(0);
        }
        
        .sidebar-hidden {
            transform: translateX(-100%);
        }
    }
    
    @media (min-width: 768px) {
        .sidebar-hidden {
            width: 0;
            overflow: hidden;
        }
    }
    
    #chat-messages::-webkit-scrollbar {
        width: 6px;
    }
    
    #chat-messages::-webkit-scrollbar-track {
        background: #f1f1f1;
    }
    
    #chat-messages::-webkit-scrollbar-thumb {
        background: #888;
        border-radius: 3px;
    }
    
    #chat-messages::-webkit-scrollbar-thumb:hover {
        background: #555;
    }
    
    #conversations-container::-webkit-scrollbar {
        width: 6px;
    }
    
    #conversations-container::-webkit-scrollbar-track {
        background: #f1f1f1;
    }
    
    #conversations-container::-webkit-scrollbar-thumb {
        background: #888;
        border-radius: 3px;
    }
    
    #conversations-container::-webkit-scrollbar-thumb:hover {
        background: #555;
    }
`;
document.head.appendChild(style);