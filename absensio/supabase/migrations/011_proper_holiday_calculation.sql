-- Migration 011: Proper universal holiday calculation for Bulgarian holidays
-- This creates a comprehensive holiday system that works for any year

-- Drop old functions
DROP FUNCTION IF EXISTS is_bulgarian_holiday(DATE);
DROP FUNCTION IF EXISTS fix_leave_balances();
DROP FUNCTION IF EXISTS apply_leave_balance_fixes();
DROP FUNCTION IF EXISTS test_leave_calculation(DATE, DATE);

-- Create a holidays table to store all holidays (better approach than hardcoding)
CREATE TABLE IF NOT EXISTS public_holidays (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holiday_date DATE NOT NULL,
    name TEXT NOT NULL,
    is_observed BOOLEAN DEFAULT FALSE, -- True if this is an observed holiday (moved from weekend)
    year INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(holiday_date)
);

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_public_holidays_date ON public_holidays(holiday_date);
CREATE INDEX IF NOT EXISTS idx_public_holidays_year ON public_holidays(year);

-- Function to calculate Orthodox Easter for any year (Meeus algorithm)
CREATE OR REPLACE FUNCTION calculate_orthodox_easter(p_year INTEGER)
RETURNS DATE AS $$
DECLARE
    a INTEGER;
    b INTEGER;
    c INTEGER;
    d INTEGER;
    e INTEGER;
    month INTEGER;
    day INTEGER;
BEGIN
    a := p_year % 19;
    b := p_year % 4;
    c := p_year % 7;
    d := (19 * a + 15) % 30;
    e := (2 * b + 4 * c + 6 * d + 6) % 7;
    
    IF (d + e) <= 9 THEN
        month := 3;
        day := 22 + d + e;
    ELSE
        month := 4;
        day := d + e - 9;
    END IF;
    
    -- Convert from Julian to Gregorian calendar (13 days difference)
    RETURN make_date(p_year, month, day) + INTERVAL '13 days';
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to populate holidays for a given year
CREATE OR REPLACE FUNCTION populate_holidays_for_year(p_year INTEGER)
RETURNS VOID AS $$
DECLARE
    v_easter DATE;
    v_date DATE;
    v_observed_date DATE;
    holiday RECORD;
BEGIN
    -- Clear existing holidays for this year
    DELETE FROM public_holidays WHERE year = p_year;
    
    -- Calculate Easter for this year
    v_easter := calculate_orthodox_easter(p_year);
    
    -- Insert fixed date holidays
    FOR holiday IN 
        SELECT * FROM (VALUES
            ('01-01'::TEXT, 'Нова година'::TEXT),
            ('03-03'::TEXT, 'Освобождение на България'::TEXT),
            ('05-01'::TEXT, 'Ден на труда'::TEXT),
            ('05-06'::TEXT, 'Гергьовден'::TEXT),
            ('05-24'::TEXT, 'Ден на българската просвета и култура'::TEXT),
            ('09-06'::TEXT, 'Ден на Съединението'::TEXT),
            ('09-22'::TEXT, 'Ден на Независимостта'::TEXT),
            ('12-24'::TEXT, 'Бъдни вечер'::TEXT),
            ('12-25'::TEXT, 'Рождество Христово'::TEXT),
            ('12-26'::TEXT, 'Втори ден на Коледа'::TEXT)
        ) AS t(month_day, name)
    LOOP
        v_date := (p_year || '-' || holiday.month_day)::DATE;
        
        -- Insert the actual holiday
        INSERT INTO public_holidays (holiday_date, name, is_observed, year)
        VALUES (v_date, holiday.name, FALSE, p_year)
        ON CONFLICT (holiday_date) DO NOTHING;
        
        -- If holiday falls on weekend, add observed holiday on following Monday
        IF EXTRACT(DOW FROM v_date) = 0 THEN -- Sunday
            v_observed_date := v_date + INTERVAL '1 day';
            INSERT INTO public_holidays (holiday_date, name, is_observed, year)
            VALUES (v_observed_date, holiday.name || ' (почивен ден)', TRUE, p_year)
            ON CONFLICT (holiday_date) DO NOTHING;
        ELSIF EXTRACT(DOW FROM v_date) = 6 THEN -- Saturday
            v_observed_date := v_date + INTERVAL '2 days';
            INSERT INTO public_holidays (holiday_date, name, is_observed, year)
            VALUES (v_observed_date, holiday.name || ' (почивен ден)', TRUE, p_year)
            ON CONFLICT (holiday_date) DO NOTHING;
        END IF;
    END LOOP;
    
    -- Insert Easter-related holidays
    INSERT INTO public_holidays (holiday_date, name, is_observed, year) VALUES
        (v_easter - INTERVAL '2 days', 'Велики петък', FALSE, p_year),
        (v_easter - INTERVAL '1 day', 'Велика събота', FALSE, p_year),
        (v_easter, 'Великден', FALSE, p_year),
        (v_easter + INTERVAL '1 day', 'Втори ден на Великден', FALSE, p_year)
    ON CONFLICT (holiday_date) DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- Populate holidays for current and next year
SELECT populate_holidays_for_year(2024);
SELECT populate_holidays_for_year(2025);

-- New function to check if a date is a holiday (using the table)
CREATE OR REPLACE FUNCTION is_holiday(check_date DATE)
RETURNS BOOLEAN AS $$
DECLARE
    v_year INTEGER;
    v_count INTEGER;
BEGIN
    v_year := EXTRACT(YEAR FROM check_date);
    
    -- Ensure holidays are populated for this year
    SELECT COUNT(*) INTO v_count FROM public_holidays WHERE year = v_year;
    IF v_count = 0 THEN
        PERFORM populate_holidays_for_year(v_year);
    END IF;
    
    -- Check if the date is a holiday
    RETURN EXISTS (SELECT 1 FROM public_holidays WHERE holiday_date = check_date);
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to check if a date is a working day
CREATE OR REPLACE FUNCTION is_working_day(check_date DATE)
RETURNS BOOLEAN AS $$
BEGIN
    -- Not a working day if it's a weekend
    IF EXTRACT(DOW FROM check_date) IN (0, 6) THEN
        RETURN FALSE;
    END IF;
    
    -- Not a working day if it's a holiday
    IF is_holiday(check_date) THEN
        RETURN FALSE;
    END IF;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to calculate working days between two dates
CREATE OR REPLACE FUNCTION calculate_working_days(
    start_date DATE,
    end_date DATE
) RETURNS INTEGER AS $$
DECLARE
    working_days INTEGER := 0;
    curr_date DATE;
BEGIN
    curr_date := start_date;
    
    WHILE curr_date <= end_date LOOP
        IF is_working_day(curr_date) THEN
            working_days := working_days + 1;
        END IF;
        curr_date := curr_date + 1;
    END LOOP;
    
    RETURN working_days;
END;
$$ LANGUAGE plpgsql STABLE;

-- Recreate the fix functions with proper holiday handling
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
        -- Calculate correct used days for approved paid leaves only
        SELECT COALESCE(SUM(
            calculate_working_days(lr.start_date, lr.end_date)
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

-- Function to apply the fixes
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
        -- Calculate correct used days
        SELECT COALESCE(SUM(
            calculate_working_days(lr.start_date, lr.end_date)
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

-- Test function to verify calculations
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
    v_curr_date DATE;
    v_total INTEGER := 0;
    v_weekends INTEGER := 0;
    v_holidays INTEGER := 0;
    v_working INTEGER := 0;
    v_breakdown TEXT := '';
BEGIN
    v_curr_date := p_start_date;
    
    WHILE v_curr_date <= p_end_date LOOP
        v_total := v_total + 1;
        
        IF EXTRACT(DOW FROM v_curr_date) IN (0, 6) THEN
            v_weekends := v_weekends + 1;
            v_breakdown := v_breakdown || TO_CHAR(v_curr_date, 'YYYY-MM-DD Day') || ' [Weekend], ';
        ELSIF is_holiday(v_curr_date) THEN
            v_holidays := v_holidays + 1;
            v_breakdown := v_breakdown || TO_CHAR(v_curr_date, 'YYYY-MM-DD Day') || ' [Holiday], ';
        ELSE
            v_working := v_working + 1;
            v_breakdown := v_breakdown || TO_CHAR(v_curr_date, 'YYYY-MM-DD Day') || ' [Working], ';
        END IF;
        
        v_curr_date := v_curr_date + 1;
    END LOOP;
    
    RETURN QUERY SELECT 
        v_total,
        v_weekends,
        v_holidays,
        v_working,
        RTRIM(v_breakdown, ', ');
END;
$$ LANGUAGE plpgsql;

-- Add specific correction for September 6, 2024 scenario
-- Sept 6 was Friday (holiday), so Sept 9 (Monday) should NOT be an additional holiday
DELETE FROM public_holidays WHERE holiday_date = '2024-09-09' AND is_observed = TRUE;

-- View to see all holidays for debugging
CREATE OR REPLACE VIEW holiday_calendar AS
SELECT 
    holiday_date,
    name,
    TO_CHAR(holiday_date, 'Day') as day_of_week,
    is_observed,
    year
FROM public_holidays
ORDER BY holiday_date;

-- Instructions:
-- 1. Run this migration to set up proper holiday handling
-- 2. Test your dates: SELECT * FROM test_leave_calculation('2024-09-05', '2024-09-10');
--    Should show: 6 total, 2 weekends, 1 holiday (Sept 6), 3 working days
-- 3. Check corrections: SELECT * FROM fix_leave_balances();
-- 4. Apply fixes: SELECT apply_leave_balance_fixes();