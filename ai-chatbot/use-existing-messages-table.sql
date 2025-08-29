-- Alternative: Modify existing 'messages' table to work with the application
-- Run this if you want to keep using the existing 'messages' table

-- Add missing columns to the messages table if they don't exist
ALTER TABLE public.messages 
ADD COLUMN IF NOT EXISTS session_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS message TEXT,
ADD COLUMN IF NOT EXISTS role VARCHAR(50),
ADD COLUMN IF NOT EXISTS user_id UUID,
ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- If you have a 'content' column, copy data to 'message' column
DO $$ 
BEGIN
    IF EXISTS (
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'messages' 
        AND column_name = 'content'
    ) THEN
        UPDATE public.messages SET message = content WHERE message IS NULL;
    END IF;
END $$;

-- If you have a 'conversation_id' column, copy data to 'session_id' column  
DO $$ 
BEGIN
    IF EXISTS (
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'messages' 
        AND column_name = 'conversation_id'
    ) THEN
        UPDATE public.messages SET session_id = conversation_id WHERE session_id IS NULL;
    END IF;
END $$;

-- Add check constraint for role
ALTER TABLE public.messages 
DROP CONSTRAINT IF EXISTS messages_role_check;

ALTER TABLE public.messages 
ADD CONSTRAINT messages_role_check 
CHECK (role IN ('user', 'assistant', 'system'));

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_messages_session_id ON public.messages(session_id);
CREATE INDEX IF NOT EXISTS idx_messages_user_id ON public.messages(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages(created_at DESC);

-- Enable RLS
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Create permissive policies
DROP POLICY IF EXISTS "Enable insert for all users" ON public.messages;
DROP POLICY IF EXISTS "Enable select for all users" ON public.messages;
DROP POLICY IF EXISTS "Enable update for all users" ON public.messages;
DROP POLICY IF EXISTS "Enable delete for all users" ON public.messages;

CREATE POLICY "Enable insert for all users" ON public.messages
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable select for all users" ON public.messages
    FOR SELECT USING (true);

CREATE POLICY "Enable update for all users" ON public.messages
    FOR UPDATE USING (true);

CREATE POLICY "Enable delete for all users" ON public.messages
    FOR DELETE USING (true);

-- Grant permissions
GRANT ALL ON public.messages TO anon;
GRANT ALL ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;

-- Show the final table structure
SELECT 
    column_name, 
    data_type, 
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'messages' 
AND table_schema = 'public'
ORDER BY ordinal_position;