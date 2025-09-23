-- Run this script to set default avatar URLs for existing users
-- This should be run after the migration 008_add_profile_pictures.sql

UPDATE profiles
SET avatar_url = 'https://avatar.vercel.sh/' || email
WHERE avatar_url IS NULL OR avatar_url = '';

-- Verify the update
SELECT id, email, avatar_url
FROM profiles
LIMIT 5;