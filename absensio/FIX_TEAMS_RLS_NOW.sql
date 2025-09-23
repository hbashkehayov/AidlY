-- IMMEDIATE FIX for teams not displaying for employees
-- Run this in your Supabase SQL Editor

-- 1. First, check what policies currently exist
SELECT 
    policyname,
    cmd,
    permissive,
    qual
FROM pg_policies 
WHERE tablename = 'teams';

-- 2. Drop ALL existing policies on teams table
DROP POLICY IF EXISTS "Only admins can manage teams" ON teams;
DROP POLICY IF EXISTS "All authenticated users can view teams" ON teams;
DROP POLICY IF EXISTS "Only admins can create teams" ON teams;
DROP POLICY IF EXISTS "Only admins can update teams" ON teams;
DROP POLICY IF EXISTS "Only admins can delete teams" ON teams;
DROP POLICY IF EXISTS "Only admins can insert teams" ON teams;
DROP POLICY IF EXISTS "Only admins can modify teams" ON teams;

-- 3. Create a simple, permissive SELECT policy that allows ALL users to view teams
CREATE POLICY "Everyone can view teams"
    ON teams 
    FOR SELECT
    USING (true);  -- This allows EVERYONE to SELECT/view teams

-- 4. Keep restrictive policies for modifications (admin only)
CREATE POLICY "Only admins can insert teams"
    ON teams 
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

CREATE POLICY "Only admins can update teams"
    ON teams 
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

CREATE POLICY "Only admins can delete teams"
    ON teams 
    FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

-- 5. Test the fix - this query should work for ANY logged-in user
SELECT 
    t.id,
    t.name,
    t.description
FROM teams t;

-- 6. Test joining profiles with teams - should also work
SELECT 
    p.id,
    p.email,
    p.full_name,
    p.team_id,
    t.name as team_name,
    t.description as team_description
FROM profiles p
LEFT JOIN teams t ON p.team_id = t.id
WHERE p.id = auth.uid();

-- If the above queries work, the issue is fixed!