# Supabase Setup Guide for AI Chatbot

## Prerequisites
You need a Supabase account. Sign up at [supabase.com](https://supabase.com) if you don't have one.

## Step 1: Create a Supabase Project

1. Go to [app.supabase.com](https://app.supabase.com)
2. Click "New Project"
3. Fill in:
   - Project name: `ai-chatbot` (or your preference)
   - Database Password: Choose a strong password
   - Region: Select closest to your users
4. Click "Create new project"

## Step 2: Get Your API Keys

1. In your Supabase project dashboard, go to **Settings** → **API**
2. You'll find:
   - **Project URL**: `https://ggytrjishfbbkceyltxb.supabase.co`
   - **Anon/Public Key**: A long string starting with `eyJ...`
   - **Service Role Key**: Another long string (keep this secret!)

## Step 3: Configure Your Laravel App

1. Copy `.env.example` to `.env` if you haven't already:
   ```bash
   cp .env.example .env
   ```

2. Add your Supabase credentials to `.env`:
   ```env
   # Supabase Configuration
   SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   SUPABASE_ANON_KEY=your_anon_public_key_here
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
   
   # Also add with VITE_ prefix for frontend
   VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   VITE_SUPABASE_ANON_KEY=your_anon_public_key_here
   ```

## Step 4: Set Up Database Tables

Run this SQL in your Supabase SQL Editor (under **SQL Editor** in dashboard):

```sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create conversations table
CREATE TABLE conversations (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    title VARCHAR(255) DEFAULT 'New Conversation',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create messages table
CREATE TABLE messages (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    role VARCHAR(50) CHECK (role IN ('user', 'assistant', 'system')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_conversations_user_id ON conversations(user_id);
CREATE INDEX idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX idx_messages_created_at ON messages(created_at);

-- Enable Row Level Security
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Create policies for conversations
CREATE POLICY "Users can view their own conversations" 
    ON conversations FOR SELECT 
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own conversations" 
    ON conversations FOR INSERT 
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own conversations" 
    ON conversations FOR UPDATE 
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own conversations" 
    ON conversations FOR DELETE 
    USING (auth.uid() = user_id);

-- Create policies for messages
CREATE POLICY "Users can view messages in their conversations" 
    ON messages FOR SELECT 
    USING (
        EXISTS (
            SELECT 1 FROM conversations 
            WHERE conversations.id = messages.conversation_id 
            AND conversations.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can create messages in their conversations" 
    ON messages FOR INSERT 
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM conversations 
            WHERE conversations.id = messages.conversation_id 
            AND conversations.user_id = auth.uid()
        )
    );

-- Enable Realtime for messages table
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
```

## Step 5: Configure Authentication

1. In Supabase Dashboard, go to **Authentication** → **Providers**
2. Ensure **Email** provider is enabled
3. Configure email settings:
   - **Enable email confirmations**: Optional (disable for testing)
   - **Minimum password length**: 6 characters

## Step 6: Build and Run Your Application

1. Install dependencies:
   ```bash
   npm install
   ```

2. Build frontend assets:
   ```bash
   npm run build
   ```

3. Start the development server:
   ```bash
   php artisan serve
   npm run dev  # In another terminal for hot-reloading
   ```

## Step 7: Test the Application

1. Visit `http://localhost:8000` (or your Laravel app URL)
2. Click "Sign Up" to create a new account
3. Enter email and password (min 6 characters)
4. If email confirmation is disabled, you'll be logged in immediately
5. Start chatting!

## Troubleshooting

### "Failed to fetch" Error
- Check that your Supabase URL is correct (should start with `https://`)
- Ensure you're using the Anon/Public key, not the Service Role key in frontend
- Check browser console for specific error messages

### Authentication Not Working
- Verify email provider is enabled in Supabase
- Check if email confirmations are required (disable for testing)
- Ensure RLS policies are correctly set up

### Messages Not Showing
- Verify the tables were created correctly
- Check that RLS policies are in place
- Ensure realtime is enabled for the messages table

### Real-time Updates Not Working
- Check that realtime is enabled in Supabase
- Verify the messages table is added to the realtime publication
- Check browser console for WebSocket errors

## Security Notes

- **Never expose** your Service Role Key in frontend code
- Always use the Anon/Public key for client-side operations
- Keep RLS (Row Level Security) enabled on all tables
- Regularly rotate your API keys in production