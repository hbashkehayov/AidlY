-- Migration 008: Fix Leave Balance Calculation
-- Disable the database trigger that incorrectly calculates leave days using calendar days
-- instead of working days. The API now handles this correctly using working days calculation.

-- Drop the trigger that automatically updates leave balance
DROP TRIGGER IF EXISTS on_leave_approved ON leave_requests;

-- Keep the function for potential future use, but modify it to be more accurate
-- This function now properly calculates working days excluding weekends and Bulgarian holidays
CREATE OR REPLACE FUNCTION update_leave_balance_on_approval()
RETURNS TRIGGER AS $$
DECLARE
    v_requested_days INTEGER := 0;
    v_current_date DATE;
    v_bulgarian_holidays DATE[];
    v_year INTEGER;
BEGIN
    -- Only process if status changed from pending to approved
    IF OLD.status = 'pending' AND NEW.status = 'approved' AND NEW.type = 'paid' THEN
        
        -- Get the year for holiday calculation
        v_year := EXTRACT(YEAR FROM NEW.start_date);
        
        -- Define Bulgarian holidays for the year (simplified version)
        -- In a production environment, this should be more comprehensive
        v_bulgarian_holidays := ARRAY[
            (v_year || '-01-01')::DATE, -- New Year
            (v_year || '-03-03')::DATE, -- National Holiday
            (v_year || '-05-01')::DATE, -- Labor Day
            (v_year || '-05-06')::DATE, -- St. George's Day
            (v_year || '-05-24')::DATE, -- Saints Cyril and Methodius Day
            (v_year || '-09-06')::DATE, -- Unification Day
            (v_year || '-09-22')::DATE, -- Independence Day
            (v_year || '-12-24')::DATE, -- Christmas Eve
            (v_year || '-12-25')::DATE, -- Christmas Day
            (v_year || '-12-26')::DATE  -- Second Day of Christmas
        ];
        
        -- Calculate working days (excluding weekends and holidays)
        v_current_date := NEW.start_date;
        WHILE v_current_date <= NEW.end_date LOOP
            -- Check if it's not a weekend (Monday = 1, Sunday = 7)
            IF EXTRACT(DOW FROM v_current_date) NOT IN (0, 6) THEN
                -- Check if it's not a holiday
                IF v_current_date != ALL(v_bulgarian_holidays) THEN
                    v_requested_days := v_requested_days + 1;
                END IF;
            END IF;
            v_current_date := v_current_date + INTERVAL '1 day';
        END LOOP;
        
        -- Update user's leave balance only if we calculated days > 0
        IF v_requested_days > 0 THEN
            UPDATE profiles
            SET used_leave_days = used_leave_days + v_requested_days
            WHERE id = NEW.user_id;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Note: The trigger is intentionally NOT recreated here.
-- Leave balance updates are now handled by the API layer for better accuracy
-- and to use the comprehensive working days calculation that includes
-- proper Bulgarian holiday handling and Orthodox Easter calculations.

-- Add a comment to the function indicating it's not in active use
COMMENT ON FUNCTION update_leave_balance_on_approval() IS 
'This function is kept for reference but not actively used. Leave balance updates are handled by the API layer for better accuracy.';