import { supabase } from '../supabase-config.js';

export class Chat {
    constructor(auth) {
        this.auth = auth;
        this.currentConversationId = null;
        this.conversations = [];
        this.messages = [];
        this.messageSubscription = null;
    }

    async init() {
        await this.loadConversations();
        if (this.conversations.length > 0) {
            await this.selectConversation(this.conversations[0].id);
        }
    }

    async loadConversations() {
        const user = this.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
            .from('conversations')
            .select('*')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false });

        if (!error) {
            this.conversations = data || [];
        }
        return this.conversations;
    }

    async createConversation(title = 'New Conversation') {
        const user = this.auth.getUser();
        if (!user) return null;

        const { data, error } = await supabase
            .from('conversations')
            .insert([{
                user_id: user.id,
                title: title,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            }])
            .select()
            .single();

        if (!error) {
            this.conversations.unshift(data);
            return data;
        }
        return null;
    }

    async selectConversation(conversationId) {
        this.currentConversationId = conversationId;
        await this.loadMessages(conversationId);
        this.subscribeToMessages(conversationId);
    }

    async loadMessages(conversationId) {
        const { data, error } = await supabase
            .from('messages')
            .select('*')
            .eq('session_id', conversationId)
            .order('created_at', { ascending: true });

        if (!error) {
            this.messages = data || [];
        }
        return this.messages;
    }

    subscribeToMessages(conversationId) {
        if (this.messageSubscription) {
            this.messageSubscription.unsubscribe();
        }

        this.messageSubscription = supabase
            .channel(`messages:${conversationId}`)
            .on('postgres_changes', 
                { 
                    event: 'INSERT', 
                    schema: 'public', 
                    table: 'messages',
                    filter: `session_id=eq.${conversationId}`
                }, 
                (payload) => {
                    this.handleNewMessage(payload.new);
                }
            )
            .subscribe();
    }

    handleNewMessage(message) {
        // Check if message already exists to prevent duplicates
        const existingMessage = this.messages.find(m => 
            m.id === message.id || 
            (m.created_at === message.created_at && m.content === message.content && m.role === message.role)
        );
        
        if (!existingMessage) {
            this.messages.push(message);
            this.renderMessage(message);
            this.scrollToBottom();
        }
    }

    async sendMessage(content) {
        const user = this.auth.getUser();
        if (!user || !this.currentConversationId) return;

        // Don't create user message in frontend - let backend handle it
        // Just send to API and let backend create both user and AI messages
        await this.getAIResponse(content);
    }

    async getAIResponse(userMessage) {
        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || ''
                },
                body: JSON.stringify({
                    message: userMessage,
                    conversation_id: this.currentConversationId,
                    user_id: this.auth.getUser() ? this.auth.getUser().id : null
                })
            });

            const data = await response.json();

            if (!data.success) {
                console.error('AI Response failed:', data);
            }
            // Backend creates both user and AI messages
            // Subscription will automatically show them in UI
        } catch (error) {
            console.error('AI response error:', error);
        }
    }

    async updateConversationTimestamp(conversationId) {
        await supabase
            .from('conversations')
            .update({ updated_at: new Date().toISOString() })
            .eq('id', conversationId);
    }

    renderConversationsList() {
        const conversationsHTML = this.conversations.map(conv => `
            <div class="conversation-item p-3 hover:bg-gray-100 cursor-pointer rounded-lg ${conv.id === this.currentConversationId ? 'bg-gray-100' : ''}"
                 data-conversation-id="${conv.id}">
                <div class="font-medium text-gray-900">${conv.title}</div>
                <div class="text-sm text-gray-500">${new Date(conv.updated_at).toLocaleDateString()}</div>
            </div>
        `).join('');

        return `
            <div class="conversations-list space-y-2">
                ${conversationsHTML || '<p class="text-gray-500 text-center p-4">No conversations yet</p>'}
            </div>
        `;
    }

    renderMessage(message) {
        const messagesContainer = document.getElementById('chat-messages');
        const messageDiv = document.createElement('div');
        messageDiv.className = `flex ${message.role === 'user' ? 'justify-end' : 'justify-start'} mb-4`;
        
        const messageBubble = document.createElement('div');
        messageBubble.className = `max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
            message.role === 'user' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-200 text-gray-800'
        }`;
        
        messageBubble.innerHTML = `
            <div class="text-sm">${this.escapeHtml(message.message || message.content || '')}</div>
            <div class="text-xs ${message.role === 'user' ? 'text-blue-100' : 'text-gray-500'} mt-1">
                ${new Date(message.created_at).toLocaleTimeString()}
            </div>
        `;
        
        messageDiv.appendChild(messageBubble);
        messagesContainer.appendChild(messageDiv);
    }

    renderAllMessages() {
        const messagesContainer = document.getElementById('chat-messages');
        messagesContainer.innerHTML = '';
        
        if (this.messages.length === 0) {
            messagesContainer.innerHTML = `
                <div class="text-center text-gray-500 text-sm p-8">
                    Start a conversation by typing a message below
                </div>
            `;
        } else {
            this.messages.forEach(message => this.renderMessage(message));
        }
        
        this.scrollToBottom();
    }

    scrollToBottom() {
        const messagesContainer = document.getElementById('chat-messages');
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    destroy() {
        if (this.messageSubscription) {
            this.messageSubscription.unsubscribe();
        }
    }
}

export default Chat;