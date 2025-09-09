-- Quick fix for teams not displaying in Profile and Calendar
-- Run this in your Supabase SQL editor

-- 1. Check current RLS policies on teams table
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies 
WHERE tablename = 'teams';

-- 2. If the policy is too restrictive, update it:
-- First drop the restrictive policy
DROP POLICY IF EXISTS "Only admins can manage teams" ON teams;

-- Create a proper SELECT policy for all authenticated users
CREATE POLICY "All authenticated users can view teams"
    ON teams FOR SELECT
    USING (auth.uid() IS NOT NULL);

-- Keep admin-only policies for modifications
CREATE POLICY "Only admins can insert teams"
    ON teams FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

CREATE POLICY "Only admins can update teams"
    ON teams FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

CREATE POLICY "Only admins can delete teams"
    ON teams FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

-- 3. Test the fix - run this query as your employee user
-- This should return the team data
SELECT 
    p.*,
    t.name as team_name,
    t.description as team_description
FROM profiles p
LEFT JOIN teams t ON p.team_id = t.id
WHERE p.id = auth.uid();