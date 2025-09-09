-- Fix sick notes deletion by adding missing DELETE policies
-- Currently only SELECT and INSERT policies exist, but DELETE is missing

-- Add policy for admins and accountants to delete sick notes
CREATE POLICY "Admins and accountants can delete sick notes"
    ON sick_notes FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() 
            AND role IN ('admin', 'accountant')
        )
    );

-- Add policy for team leaders to delete their team members' sick notes
CREATE POLICY "Team leaders can delete team sick notes"
    ON sick_notes FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM profiles p1
            JOIN profiles p2 ON p1.team_id = p2.team_id
            WHERE p1.id = auth.uid() 
            AND p1.role = 'team_leader'
            AND p2.id = sick_notes.user_id
        )
    );

-- Optional: Allow users to delete their own sick notes (uncomment if needed)
-- CREATE POLICY "Users can delete their own sick notes"
--     ON sick_notes FOR DELETE
--     USING (user_id = auth.uid());