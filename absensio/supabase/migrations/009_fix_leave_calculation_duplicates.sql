-- Migration 009: Fix duplicate leave calculation issue
-- This migration removes the database trigger that was causing double deduction of leave days
-- and ensures leave calculations are only done by the API layer using working days

-- Step 1: Drop the problematic trigger if it exists
DROP TRIGGER IF EXISTS on_leave_approved ON leave_requests;

-- Step 2: Drop the old function that uses calendar days
DROP FUNCTION IF EXISTS update_leave_balance_on_approval() CASCADE;

-- Step 3: Create a query to audit and fix existing incorrect balances
-- This will recalculate used_leave_days based on approved paid leave requests only
CREATE OR REPLACE FUNCTION fix_leave_balances()
RETURNS TABLE (
    user_id UUID,
    full_name TEXT,
    old_used_days INTEGER,
    correct_used_days INTEGER,
    difference INTEGER
) AS $$
DECLARE
    v_user RECORD;
    v_correct_days INTEGER;
BEGIN
    FOR v_user IN 
        SELECT p.id, p.full_name, p.used_leave_days
        FROM profiles p
    LOOP
        -- Calculate the correct number of used days
        -- This counts only APPROVED PAID leave requests
        SELECT COALESCE(SUM(
            -- Calculate working days for each approved paid leave
            -- Simplified calculation (counting weekdays only, not holidays)
            (
                SELECT COUNT(*)::INTEGER
                FROM generate_series(
                    lr.start_date::timestamp,
                    lr.end_date::timestamp,
                    '1 day'::interval
                ) AS day
                WHERE EXTRACT(DOW FROM day) NOT IN (0, 6) -- Exclude Saturday (6) and Sunday (0)
            )
        ), 0) INTO v_correct_days
        FROM leave_requests lr
        WHERE lr.user_id = v_user.id
        AND lr.status = 'approved'
        AND lr.type = 'paid';
        
        -- Return the comparison
        user_id := v_user.id;
        full_name := v_user.full_name;
        old_used_days := v_user.used_leave_days;
        correct_used_days := v_correct_days;
        difference := v_user.used_leave_days - v_correct_days;
        
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Step 4: Create function to actually fix the balances
CREATE OR REPLACE FUNCTION apply_leave_balance_fixes()
RETURNS TEXT AS $$
DECLARE
    v_updated_count INTEGER := 0;
    v_user RECORD;
    v_correct_days INTEGER;
BEGIN
    FOR v_user IN 
        SELECT p.id, p.used_leave_days
        FROM profiles p
    LOOP
        -- Calculate the correct number of used days
        SELECT COALESCE(SUM(
            -- Calculate working days for each approved paid leave
            (
                SELECT COUNT(*)::INTEGER
                FROM generate_series(
                    lr.start_date::timestamp,
                    lr.end_date::timestamp,
                    '1 day'::interval
                ) AS day
                WHERE EXTRACT(DOW FROM day) NOT IN (0, 6)
            )
        ), 0) INTO v_correct_days
        FROM leave_requests lr
        WHERE lr.user_id = v_user.id
        AND lr.status = 'approved'
        AND lr.type = 'paid';
        
        -- Update if different
        IF v_user.used_leave_days != v_correct_days THEN
            UPDATE profiles 
            SET used_leave_days = v_correct_days,
                updated_at = NOW()
            WHERE id = v_user.id;
            
            v_updated_count := v_updated_count + 1;
        END IF;
    END LOOP;
    
    RETURN 'Fixed leave balances for ' || v_updated_count || ' users';
END;
$$ LANGUAGE plpgsql;

-- Step 5: Add audit logging for leave balance changes
CREATE TABLE IF NOT EXISTS leave_balance_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id),
    old_value INTEGER,
    new_value INTEGER,
    change_reason TEXT,
    changed_by UUID REFERENCES profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 6: Create index for performance
CREATE INDEX IF NOT EXISTS idx_leave_balance_audit_user ON leave_balance_audit(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_balance_audit_created ON leave_balance_audit(created_at);

-- Step 7: Add a comment explaining the change
COMMENT ON TABLE leave_balance_audit IS 
'Tracks changes to user leave balances for audit purposes. Created after fixing duplicate calculation issue.';

-- Instructions for running this migration:
-- 1. First, run: SELECT * FROM fix_leave_balances(); 
--    to see what changes will be made
-- 2. If the changes look correct, run: SELECT apply_leave_balance_fixes();
--    to apply the fixes
-- 3. The trigger is now removed, so only the API will handle leave calculations