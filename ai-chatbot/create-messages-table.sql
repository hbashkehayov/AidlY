-- Create the chat_messages table in Supabase
-- Run this in your Supabase SQL Editor

-- First, check if we need to rename or create the table
DO $$ 
BEGIN
    -- If 'messages' table exists, rename it to 'chat_messages'
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'messages' AND table_schema = 'public') THEN
        ALTER TABLE IF EXISTS public.messages RENAME TO chat_messages;
        RAISE NOTICE 'Renamed messages table to chat_messages';
    END IF;
END $$;

-- Create chat_messages table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.chat_messages (
    id BIGSERIAL PRIMARY KEY,
    session_id VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    user_id UUID NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON public.chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id ON public.chat_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON public.chat_messages(created_at DESC);

-- Enable Row Level Security
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Enable insert for all users" ON public.chat_messages;
DROP POLICY IF EXISTS "Enable select for all users" ON public.chat_messages;
DROP POLICY IF EXISTS "Enable update for all users" ON public.chat_messages;
DROP POLICY IF EXISTS "Enable delete for all users" ON public.chat_messages;

-- Create permissive policies for development
-- NOTE: In production, you should restrict these based on authentication
CREATE POLICY "Enable insert for all users" ON public.chat_messages
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable select for all users" ON public.chat_messages
    FOR SELECT USING (true);

CREATE POLICY "Enable update for all users" ON public.chat_messages
    FOR UPDATE USING (true);

CREATE POLICY "Enable delete for all users" ON public.chat_messages
    FOR DELETE USING (true);

-- Create a function to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically update updated_at
DROP TRIGGER IF EXISTS update_chat_messages_updated_at ON public.chat_messages;
CREATE TRIGGER update_chat_messages_updated_at
    BEFORE UPDATE ON public.chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Grant permissions
GRANT ALL ON public.chat_messages TO anon;
GRANT ALL ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;

-- Verify the table was created
SELECT 
    column_name, 
    data_type, 
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'chat_messages' 
AND table_schema = 'public'
ORDER BY ordinal_position;