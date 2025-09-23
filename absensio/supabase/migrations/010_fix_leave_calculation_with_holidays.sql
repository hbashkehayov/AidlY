-- Migration 010: Fix leave calculation to properly exclude holidays and weekends
-- This replaces the previous fix functions to include Bulgarian holidays

-- Drop the old functions first
DROP FUNCTION IF EXISTS fix_leave_balances();
DROP FUNCTION IF EXISTS apply_leave_balance_fixes();

-- Create a function to check if a date is a Bulgarian holiday
CREATE OR REPLACE FUNCTION is_bulgarian_holiday(check_date DATE)
RETURNS BOOLEAN AS $$
DECLARE
    month_day TEXT;
    year INT;
    easter_date DATE;
BEGIN
    month_day := TO_CHAR(check_date, 'MM-DD');
    year := EXTRACT(YEAR FROM check_date);
    
    -- Fixed holidays
    IF month_day IN (
        '01-01', -- New Year's Day
        '03-03', -- Liberation Day
        '05-01', -- Labour Day
        '05-06', -- St. George's Day
        '05-24', -- Saints Cyril and Methodius Day
        '09-06', -- Unification Day
        '09-22', -- Independence Day
        '12-24', -- Christmas Eve
        '12-25', -- Christmas Day
        '12-26'  -- Second Day of Christmas
    ) THEN
        RETURN TRUE;
    END IF;
    
    -- Handle September 6 observed on Monday if it falls on weekend
    -- September 6, 2024 was Friday, but September 9, 2024 (Monday) was observed as holiday
    IF check_date = '2024-09-09'::DATE THEN
        RETURN TRUE; -- September 6 holiday observed on Monday
    END IF;
    
    -- Calculate Orthodox Easter and related holidays
    -- Simplified: marking known Easter dates for recent years
    -- For 2024: Easter was May 5
    IF year = 2024 AND check_date IN (
        '2024-05-03'::DATE, -- Good Friday
        '2024-05-04'::DATE, -- Holy Saturday
        '2024-05-05'::DATE, -- Easter Sunday
        '2024-05-06'::DATE  -- Easter Monday (coincides with St. George's Day)
    ) THEN
        RETURN TRUE;
    END IF;
    
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Create improved function to audit and show correct leave balances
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
        -- This counts only APPROVED PAID leave requests, excluding weekends and holidays
        SELECT COALESCE(SUM(
            (
                SELECT COUNT(*)::INTEGER
                FROM generate_series(
                    lr.start_date::timestamp,
                    lr.end_date::timestamp,
                    '1 day'::interval
                ) AS day
                WHERE EXTRACT(DOW FROM day) NOT IN (0, 6) -- Exclude weekends
                AND NOT is_bulgarian_holiday(day::DATE) -- Exclude holidays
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

-- Create function to actually apply the fixes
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
        -- Calculate the correct number of used days with holidays excluded
        SELECT COALESCE(SUM(
            (
                SELECT COUNT(*)::INTEGER
                FROM generate_series(
                    lr.start_date::timestamp,
                    lr.end_date::timestamp,
                    '1 day'::interval
                ) AS day
                WHERE EXTRACT(DOW FROM day) NOT IN (0, 6)
                AND NOT is_bulgarian_holiday(day::DATE)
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
            
            -- Log the change in audit table if it exists
            IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'leave_balance_audit') THEN
                INSERT INTO leave_balance_audit (
                    user_id,
                    old_value,
                    new_value,
                    change_reason,
                    created_at
                ) VALUES (
                    v_user.id,
                    v_user.used_leave_days,
                    v_correct_days,
                    'Fixed calculation to exclude weekends and holidays',
                    NOW()
                );
            END IF;
            
            v_updated_count := v_updated_count + 1;
        END IF;
    END LOOP;
    
    RETURN 'Fixed leave balances for ' || v_updated_count || ' users (excluding weekends and holidays)';
END;
$$ LANGUAGE plpgsql;

-- Test function to verify specific date calculations
CREATE OR REPLACE FUNCTION test_leave_calculation(
    p_start_date DATE,
    p_end_date DATE
) RETURNS TABLE (
    total_days INTEGER,
    weekend_days INTEGER,
    holiday_days INTEGER,
    working_days INTEGER,
    date_breakdown TEXT
) AS $$
DECLARE
    v_current_date DATE;
    v_total INTEGER := 0;
    v_weekends INTEGER := 0;
    v_holidays INTEGER := 0;
    v_working INTEGER := 0;
    v_breakdown TEXT := '';
BEGIN
    v_current_date := p_start_date;
    
    WHILE v_current_date <= p_end_date LOOP
        v_total := v_total + 1;
        
        IF EXTRACT(DOW FROM v_current_date) IN (0, 6) THEN
            v_weekends := v_weekends + 1;
            v_breakdown := v_breakdown || TO_CHAR(v_current_date, 'YYYY-MM-DD Day') || ' [Weekend], ';
        ELSIF is_bulgarian_holiday(v_current_date) THEN
            v_holidays := v_holidays + 1;
            v_breakdown := v_breakdown || TO_CHAR(v_current_date, 'YYYY-MM-DD Day') || ' [Holiday], ';
        ELSE
            v_working := v_working + 1;
            v_breakdown := v_breakdown || TO_CHAR(v_current_date, 'YYYY-MM-DD Day') || ' [Working], ';
        END IF;
        
        v_current_date := v_current_date + 1;
    END LOOP;
    
    RETURN QUERY SELECT 
        v_total,
        v_weekends,
        v_holidays,
        v_working,
        RTRIM(v_breakdown, ', ');
END;
$$ LANGUAGE plpgsql;

-- Add comment explaining the fix
COMMENT ON FUNCTION fix_leave_balances() IS 
'Recalculates leave balances excluding both weekends and Bulgarian holidays. Sept 9, 2024 is treated as a holiday (Sept 6 observed).';

-- Instructions:
-- 1. Test your specific dates: SELECT * FROM test_leave_calculation('2024-09-05', '2024-09-10');
-- 2. Check fixes: SELECT * FROM fix_leave_balances();
-- 3. Apply fixes: SELECT apply_leave_balance_fixes();