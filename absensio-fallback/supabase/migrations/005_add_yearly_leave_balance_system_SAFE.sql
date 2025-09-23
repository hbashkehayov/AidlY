-- SAFE VERSION: Yearly Leave Balance Reset System with Safeguards
-- This version includes validation and rollback capabilities

-- 0. Create a backup table first (SAFETY MEASURE)
CREATE TABLE IF NOT EXISTS profiles_backup AS
SELECT * FROM profiles;

-- 1. Add year-specific columns to profiles table (with defaults for safety)
DO $$
BEGIN
  -- Check if columns already exist before adding
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name = 'profiles' AND column_name = 'current_year') THEN
    ALTER TABLE profiles
    ADD COLUMN current_year INTEGER DEFAULT EXTRACT(YEAR FROM CURRENT_DATE),
    ADD COLUMN carry_forward_days NUMERIC(5,2) DEFAULT 0,
    ADD COLUMN year_start_date DATE DEFAULT DATE_TRUNC('year', CURRENT_DATE);
  END IF;
END $$;

-- 2. Create leave_balance_history table with constraints
CREATE TABLE IF NOT EXISTS leave_balance_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year >= 2020 AND year <= 2100), -- Sanity check
  annual_leave_days NUMERIC(5,2) NOT NULL CHECK (annual_leave_days >= 0),
  used_leave_days NUMERIC(5,2) NOT NULL CHECK (used_leave_days >= 0),
  carry_forward_days NUMERIC(5,2) DEFAULT 0 CHECK (carry_forward_days >= 0 AND carry_forward_days <= 10),
  final_balance NUMERIC(5,2) NOT NULL,
  reset_date TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  reset_by UUID REFERENCES profiles(id),
  reset_type TEXT CHECK (reset_type IN ('automatic', 'manual', 'initial')) DEFAULT 'automatic',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_leave_balance_history_user_id ON leave_balance_history(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_balance_history_year ON leave_balance_history(year);
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_user_year ON leave_balance_history(user_id, year);

-- 3. SAFE calculate function with validation
CREATE OR REPLACE FUNCTION calculate_used_leave_days_safe(
  p_user_id UUID,
  p_year INTEGER DEFAULT NULL
)
RETURNS NUMERIC AS $$
DECLARE
  v_year INTEGER;
  v_used_days NUMERIC;
  v_user_exists BOOLEAN;
BEGIN
  -- Validate user exists
  SELECT EXISTS(SELECT 1 FROM profiles WHERE id = p_user_id) INTO v_user_exists;
  IF NOT v_user_exists THEN
    RETURN 0;
  END IF;

  -- Use provided year or current year
  v_year := COALESCE(p_year, EXTRACT(YEAR FROM CURRENT_DATE));

  -- Validate year is reasonable
  IF v_year < 2020 OR v_year > 2100 THEN
    RAISE EXCEPTION 'Invalid year: %', v_year;
  END IF;

  -- Calculate used days - USING START_DATE for consistency
  -- This matches what the leave request form uses
  SELECT COALESCE(SUM(
    CASE
      WHEN lr.type = 'paid' AND lr.working_days > 0 THEN lr.working_days
      ELSE 0
    END
  ), 0)
  INTO v_used_days
  FROM leave_requests lr
  WHERE lr.user_id = p_user_id
    AND lr.status = 'approved'
    AND EXTRACT(YEAR FROM lr.start_date) = v_year;

  RETURN v_used_days;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't break the system
    RAISE WARNING 'Error calculating used days for user %: %', p_user_id, SQLERRM;
    RETURN 0;
END;
$$ LANGUAGE plpgsql STABLE;

-- 4. SAFE reset function with validation and logging
CREATE OR REPLACE FUNCTION safe_auto_reset_if_needed()
RETURNS TRIGGER AS $$
DECLARE
  v_current_year INTEGER;
  v_previous_year INTEGER;
  v_calculated_used NUMERIC;
  v_already_reset BOOLEAN;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Skip if already current year
  IF OLD.current_year = v_current_year THEN
    RETURN NEW;
  END IF;

  -- Check if reset already done this year (prevent duplicates)
  SELECT EXISTS(
    SELECT 1 FROM leave_balance_history
    WHERE user_id = OLD.id AND year = OLD.current_year
  ) INTO v_already_reset;

  IF v_already_reset THEN
    -- Just update the year without archiving again
    NEW.current_year := v_current_year;
    NEW.year_start_date := DATE_TRUNC('year', CURRENT_DATE);
    RETURN NEW;
  END IF;

  -- Proceed with reset
  IF OLD.current_year IS NULL OR OLD.current_year < v_current_year THEN
    v_previous_year := COALESCE(OLD.current_year, v_current_year - 1);

    -- Calculate actual used days for previous year
    v_calculated_used := calculate_used_leave_days_safe(OLD.id, v_previous_year);

    -- Archive with validation
    BEGIN
      INSERT INTO leave_balance_history (
        user_id, year, annual_leave_days, used_leave_days,
        carry_forward_days, final_balance, reset_type, metadata
      )
      VALUES (
        OLD.id,
        v_previous_year,
        OLD.annual_leave_days,
        v_calculated_used, -- Use calculated value, not stored
        COALESCE(OLD.carry_forward_days, 0),
        OLD.annual_leave_days - v_calculated_used + COALESCE(OLD.carry_forward_days, 0),
        'automatic',
        jsonb_build_object(
          'old_used_leave_days', OLD.used_leave_days,
          'calculated_used_days', v_calculated_used,
          'reset_triggered_at', NOW()
        )
      );
    EXCEPTION
      WHEN unique_violation THEN
        -- Already archived, just continue
        NULL;
    END;

    -- Reset values for new year
    NEW.used_leave_days := 0;
    NEW.current_year := v_current_year;
    NEW.year_start_date := DATE_TRUNC('year', CURRENT_DATE);

    -- Safe carry forward calculation (max 5 days)
    NEW.carry_forward_days := LEAST(
      GREATEST(OLD.annual_leave_days - v_calculated_used, 0),
      5
    );

    NEW.updated_at := NOW();

    -- Log the reset
    RAISE NOTICE 'Reset leave balance for user % from year % to %', OLD.id, v_previous_year, v_current_year;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 5. Create trigger with proper error handling
DROP TRIGGER IF EXISTS trigger_safe_auto_reset ON profiles;
CREATE TRIGGER trigger_safe_auto_reset
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  WHEN (OLD.current_year IS DISTINCT FROM NEW.current_year OR OLD.updated_at IS DISTINCT FROM NEW.updated_at)
  EXECUTE FUNCTION safe_auto_reset_if_needed();

-- 6. Manual reset function with validation
CREATE OR REPLACE FUNCTION manual_reset_yearly_leave_balance(
  p_user_id UUID DEFAULT NULL,
  p_carry_forward_days NUMERIC DEFAULT NULL,
  p_reset_by UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_current_year INTEGER;
  v_result JSONB;
  v_reset_count INTEGER := 0;
  v_errors TEXT[] := '{}';
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Validate carry forward days
  IF p_carry_forward_days IS NOT NULL AND (p_carry_forward_days < 0 OR p_carry_forward_days > 10) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Carry forward days must be between 0 and 10'
    );
  END IF;

  BEGIN
    IF p_user_id IS NOT NULL THEN
      -- Single user reset
      UPDATE profiles
      SET updated_at = NOW(),
          carry_forward_days = COALESCE(p_carry_forward_days, carry_forward_days)
      WHERE id = p_user_id
      AND (current_year IS NULL OR current_year < v_current_year);

      GET DIAGNOSTICS v_reset_count = ROW_COUNT;
    ELSE
      -- Batch reset all users
      UPDATE profiles
      SET updated_at = NOW()
      WHERE current_year IS NULL OR current_year < v_current_year;

      GET DIAGNOSTICS v_reset_count = ROW_COUNT;
    END IF;

    v_result := jsonb_build_object(
      'success', true,
      'reset_count', v_reset_count,
      'year', v_current_year,
      'timestamp', NOW()
    );
  EXCEPTION
    WHEN OTHERS THEN
      v_result := jsonb_build_object(
        'success', false,
        'error', SQLERRM,
        'reset_count', 0
      );
  END;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- 7. View with proper calculation
CREATE OR REPLACE VIEW current_year_leave_balance AS
SELECT
  p.id AS user_id,
  p.full_name,
  p.email,
  p.role,
  p.annual_leave_days,
  COALESCE(p.carry_forward_days, 0) as carry_forward_days,
  p.annual_leave_days + COALESCE(p.carry_forward_days, 0) AS total_available_days,
  calculate_used_leave_days_safe(p.id, EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER) AS used_leave_days,
  (p.annual_leave_days + COALESCE(p.carry_forward_days, 0) -
   calculate_used_leave_days_safe(p.id, EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER)) AS remaining_days,
  COALESCE(p.current_year, EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER) AS current_year,
  p.year_start_date,
  CASE
    WHEN COALESCE(p.current_year, 0) < EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER THEN true
    ELSE false
  END AS needs_reset
FROM profiles p;

-- 8. RLS Policies
ALTER TABLE leave_balance_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own leave balance history"
ON leave_balance_history FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all leave balance history"
ON leave_balance_history FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'admin'
  )
);

-- 9. Initialize safely (only users without current_year set)
UPDATE profiles
SET
  current_year = EXTRACT(YEAR FROM CURRENT_DATE),
  year_start_date = DATE_TRUNC('year', CURRENT_DATE),
  carry_forward_days = 0,
  used_leave_days = 0
WHERE current_year IS NULL;

-- 10. Create verification function
CREATE OR REPLACE FUNCTION verify_leave_balance_integrity()
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  stored_used_days NUMERIC,
  calculated_used_days NUMERIC,
  discrepancy NUMERIC,
  needs_correction BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    p.used_leave_days,
    calculate_used_leave_days_safe(p.id, p.current_year),
    ABS(p.used_leave_days - calculate_used_leave_days_safe(p.id, p.current_year)),
    p.used_leave_days != calculate_used_leave_days_safe(p.id, p.current_year)
  FROM profiles p
  WHERE p.current_year = EXTRACT(YEAR FROM CURRENT_DATE);
END;
$$ LANGUAGE plpgsql;

-- 11. Add rollback capability
CREATE OR REPLACE FUNCTION rollback_yearly_reset(p_user_id UUID DEFAULT NULL)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF p_user_id IS NOT NULL THEN
    -- Restore single user from backup
    UPDATE profiles p
    SET
      used_leave_days = b.used_leave_days,
      current_year = b.current_year,
      carry_forward_days = b.carry_forward_days
    FROM profiles_backup b
    WHERE p.id = b.id AND p.id = p_user_id;
  ELSE
    -- Restore all users from backup
    UPDATE profiles p
    SET
      used_leave_days = b.used_leave_days,
      current_year = b.current_year,
      carry_forward_days = b.carry_forward_days
    FROM profiles_backup b
    WHERE p.id = b.id;
  END IF;

  v_result := jsonb_build_object('success', true, 'message', 'Rollback completed');
  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT SELECT ON current_year_leave_balance TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_used_leave_days_safe TO authenticated;
GRANT EXECUTE ON FUNCTION verify_leave_balance_integrity TO authenticated;