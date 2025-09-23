-- Migration to add profile picture support
-- This adds avatar_url column to profiles table and creates storage bucket

-- 1. Add avatar_url column to profiles table
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- 2. Set default avatar URLs for existing users (based on their email)
UPDATE profiles
SET avatar_url = 'https://avatar.vercel.sh/' || email
WHERE avatar_url IS NULL;

-- 3. Create comment for the new column
COMMENT ON COLUMN profiles.avatar_url IS 'URL to user profile picture stored in Supabase Storage or default avatar service';

-- 3. Create storage bucket for profile pictures (this needs to be done via Supabase Dashboard or API)
-- INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
-- VALUES (
--   'profile-pictures',
--   'profile-pictures',
--   true,
--   5242880, -- 5MB
--   ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp']
-- );

-- 4. Add RLS policies for storage bucket (these would be added via Supabase Dashboard)
-- Storage policies need to be created via the Supabase Dashboard or API
-- Policy: "Users can upload their own profile pictures"
-- Policy: "Users can view all profile pictures"
-- Policy: "Users can update their own profile pictures"
-- Policy: "Users can delete their own profile pictures"

-- 5. Create index for avatar_url for potential future queries
CREATE INDEX IF NOT EXISTS idx_profiles_avatar_url ON profiles(avatar_url)
WHERE avatar_url IS NOT NULL;

-- 6. Add trigger to clean up old avatar files when updated (optional, for future implementation)
-- This would require a custom function to delete files from storage
-- when the avatar_url is changed or the profile is deleted