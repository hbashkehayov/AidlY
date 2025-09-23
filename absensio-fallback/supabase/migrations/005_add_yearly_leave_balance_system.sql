-- Migration to add yearly leave balance tracking system
-- This adds proper yearly reset functionality while maintaining calculation logic

-- 1. Add year-specific columns to profiles table
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS current_year INTEGER DEFAULT EXTRACT(YEAR FROM CURRENT_DATE),
ADD COLUMN IF NOT EXISTS carry_forward_days NUMERIC(5,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS year_start_date DATE DEFAULT DATE_TRUNC('year', CURRENT_DATE);

-- 2. Create leave_balance_history table for audit trail
CREATE TABLE IF NOT EXISTS leave_balance_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  annual_leave_days NUMERIC(5,2) NOT NULL,
  used_leave_days NUMERIC(5,2) NOT NULL,
  carry_forward_days NUMERIC(5,2) DEFAULT 0,
  final_balance NUMERIC(5,2) NOT NULL,
  reset_date TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  reset_by UUID REFERENCES profiles(id),
  reset_type TEXT CHECK (reset_type IN ('automatic', 'manual', 'initial')) DEFAULT 'automatic',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_leave_balance_history_user_id ON leave_balance_history(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_balance_history_year ON leave_balance_history(year);
CREATE INDEX IF NOT EXISTS idx_leave_balance_history_user_year ON leave_balance_history(user_id, year);

-- 3. Create function to calculate year-specific used days
CREATE OR REPLACE FUNCTION calculate_used_leave_days(
  p_user_id UUID,
  p_year INTEGER DEFAULT NULL
)
RETURNS NUMERIC AS $$
DECLARE
  v_year INTEGER;
  v_used_days NUMERIC;
BEGIN
  -- Use provided year or current year
  v_year := COALESCE(p_year, EXTRACT(YEAR FROM CURRENT_DATE));

  -- Calculate used days from approved paid leave requests for the specific year
  SELECT COALESCE(SUM(
    CASE
      WHEN lr.type = 'paid' THEN lr.working_days
      ELSE 0
    END
  ), 0)
  INTO v_used_days
  FROM leave_requests lr
  WHERE lr.user_id = p_user_id
    AND lr.status = 'approved'
    AND EXTRACT(YEAR FROM lr.start_date) = v_year;

  RETURN v_used_days;
END;
$$ LANGUAGE plpgsql;

-- 4. Create function to reset yearly leave balance
CREATE OR REPLACE FUNCTION reset_yearly_leave_balance(
  p_user_id UUID DEFAULT NULL,
  p_carry_forward_days NUMERIC DEFAULT 0,
  p_reset_by UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_current_year INTEGER;
  v_previous_year INTEGER;
  v_user RECORD;
  v_result JSONB;
  v_reset_count INTEGER := 0;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);
  v_previous_year := v_current_year - 1;

  -- If specific user_id provided, reset only that user
  IF p_user_id IS NOT NULL THEN
    SELECT * INTO v_user FROM profiles WHERE id = p_user_id;

    IF v_user IS NOT NULL THEN
      -- Archive previous year's balance
      INSERT INTO leave_balance_history (
        user_id, year, annual_leave_days, used_leave_days,
        carry_forward_days, final_balance, reset_by, reset_type
      )
      VALUES (
        v_user.id,
        v_previous_year,
        v_user.annual_leave_days,
        calculate_used_leave_days(v_user.id, v_previous_year),
        v_user.carry_forward_days,
        v_user.annual_leave_days - calculate_used_leave_days(v_user.id, v_previous_year) + v_user.carry_forward_days,
        p_reset_by,
        CASE WHEN p_reset_by IS NULL THEN 'automatic' ELSE 'manual' END
      );

      -- Reset user's balance for new year
      UPDATE profiles
      SET
        used_leave_days = 0,
        carry_forward_days = LEAST(p_carry_forward_days, 5), -- Cap carry forward at 5 days
        current_year = v_current_year,
        year_start_date = DATE_TRUNC('year', CURRENT_DATE),
        updated_at = NOW()
      WHERE id = v_user.id;

      v_reset_count := 1;
    END IF;
  ELSE
    -- Reset all users (for automated yearly reset)
    -- Archive all users' previous year balances
    INSERT INTO leave_balance_history (
      user_id, year, annual_leave_days, used_leave_days,
      carry_forward_days, final_balance, reset_type
    )
    SELECT
      p.id,
      v_previous_year,
      p.annual_leave_days,
      calculate_used_leave_days(p.id, v_previous_year),
      p.carry_forward_days,
      p.annual_leave_days - calculate_used_leave_days(p.id, v_previous_year) + p.carry_forward_days,
      'automatic'
    FROM profiles p
    WHERE p.current_year < v_current_year;

    -- Reset all users' balances
    UPDATE profiles
    SET
      used_leave_days = 0,
      carry_forward_days = 0, -- No automatic carry forward for bulk reset
      current_year = v_current_year,
      year_start_date = DATE_TRUNC('year', CURRENT_DATE),
      updated_at = NOW()
    WHERE current_year < v_current_year;

    GET DIAGNOSTICS v_reset_count = ROW_COUNT;
  END IF;

  -- Return result
  v_result := jsonb_build_object(
    'success', true,
    'reset_count', v_reset_count,
    'year', v_current_year,
    'timestamp', NOW()
  );

  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- 5. Create scheduled function to check and perform yearly reset
CREATE OR REPLACE FUNCTION check_and_perform_yearly_reset()
RETURNS JSONB AS $$
DECLARE
  v_current_year INTEGER;
  v_needs_reset BOOLEAN;
  v_result JSONB;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Check if any users need reset (their current_year is less than actual year)
  SELECT EXISTS(
    SELECT 1 FROM profiles
    WHERE current_year < v_current_year
    LIMIT 1
  ) INTO v_needs_reset;

  IF v_needs_reset THEN
    -- Perform the reset for all users who need it
    v_result := reset_yearly_leave_balance();
  ELSE
    v_result := jsonb_build_object(
      'success', true,
      'message', 'No reset needed',
      'year', v_current_year
    );
  END IF;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- 6. Create view for current year leave balance
CREATE OR REPLACE VIEW current_year_leave_balance AS
SELECT
  p.id AS user_id,
  p.full_name,
  p.email,
  p.role,
  p.annual_leave_days,
  p.carry_forward_days,
  p.annual_leave_days + p.carry_forward_days AS total_available_days,
  calculate_used_leave_days(p.id, EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER) AS used_leave_days,
  (p.annual_leave_days + p.carry_forward_days - calculate_used_leave_days(p.id, EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER)) AS remaining_days,
  p.current_year,
  p.year_start_date
FROM profiles p;

-- 7. Add RLS policies for leave_balance_history
ALTER TABLE leave_balance_history ENABLE ROW LEVEL SECURITY;

-- Users can view their own history
CREATE POLICY "Users can view own leave balance history"
ON leave_balance_history FOR SELECT
USING (auth.uid() = user_id);

-- Admins and accountants can view all history
CREATE POLICY "Admins and accountants can view all leave balance history"
ON leave_balance_history FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role IN ('admin', 'accountant')
  )
);

-- Only admins can insert history records (for manual resets)
CREATE POLICY "Only admins can create leave balance history"
ON leave_balance_history FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'admin'
  )
);

-- 8. Create trigger to auto-check for yearly reset on profile access
CREATE OR REPLACE FUNCTION trigger_check_yearly_reset()
RETURNS TRIGGER AS $$
BEGIN
  -- Only check on SELECT operations and if it's a new year
  IF TG_OP = 'UPDATE' OR TG_OP = 'SELECT' THEN
    IF NEW.current_year < EXTRACT(YEAR FROM CURRENT_DATE) THEN
      -- Reset this user's balance
      PERFORM reset_yearly_leave_balance(NEW.id, 0, NULL);
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Note: Trigger on SELECT requires special handling, so we'll use the function approach instead

-- 9. Function to automatically reset a user if needed when their data is accessed
CREATE OR REPLACE FUNCTION auto_reset_if_needed()
RETURNS TRIGGER AS $$
DECLARE
  v_current_year INTEGER;
  v_previous_year INTEGER;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Only proceed if user needs reset
  IF OLD.current_year IS NULL OR OLD.current_year < v_current_year THEN
    v_previous_year := COALESCE(OLD.current_year, v_current_year - 1);

    -- Archive previous year's balance (avoid duplicates)
    INSERT INTO leave_balance_history (
      user_id, year, annual_leave_days, used_leave_days,
      carry_forward_days, final_balance, reset_type
    )
    VALUES (
      OLD.id,
      v_previous_year,
      OLD.annual_leave_days,
      calculate_used_leave_days(OLD.id, v_previous_year),
      COALESCE(OLD.carry_forward_days, 0),
      OLD.annual_leave_days - calculate_used_leave_days(OLD.id, v_previous_year) + COALESCE(OLD.carry_forward_days, 0),
      'automatic'
    )
    ON CONFLICT (user_id, year) DO NOTHING;

    -- Reset values for new year
    NEW.used_leave_days := 0;
    NEW.current_year := v_current_year;
    NEW.year_start_date := DATE_TRUNC('year', CURRENT_DATE);
    -- Carry forward up to 5 days from unused leave
    NEW.carry_forward_days := LEAST(
      GREATEST(OLD.annual_leave_days - calculate_used_leave_days(OLD.id, v_previous_year), 0),
      5
    );
    NEW.updated_at := NOW();
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 10. Create trigger for automatic reset on any profile update
DROP TRIGGER IF EXISTS trigger_auto_reset_on_update ON profiles;
CREATE TRIGGER trigger_auto_reset_on_update
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION auto_reset_if_needed();

-- 11. Function to get profile with automatic reset check
CREATE OR REPLACE FUNCTION get_profile_auto_reset(p_user_id UUID)
RETURNS SETOF profiles AS $$
DECLARE
  v_current_year INTEGER;
  v_user_year INTEGER;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Check if user needs reset
  SELECT current_year INTO v_user_year
  FROM profiles
  WHERE id = p_user_id;

  -- Trigger update if needed (which will trigger auto reset)
  IF v_user_year IS NULL OR v_user_year < v_current_year THEN
    UPDATE profiles
    SET updated_at = NOW()
    WHERE id = p_user_id;
  END IF;

  -- Return updated profile
  RETURN QUERY
  SELECT * FROM profiles WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql;

-- 12. Override the calculate_used_leave_days to always use current year if not specified
CREATE OR REPLACE FUNCTION calculate_used_leave_days(
  p_user_id UUID,
  p_year INTEGER DEFAULT NULL
)
RETURNS NUMERIC AS $$
DECLARE
  v_year INTEGER;
  v_used_days NUMERIC;
BEGIN
  -- Use provided year or current year
  v_year := COALESCE(p_year, EXTRACT(YEAR FROM CURRENT_DATE));

  -- Calculate used days from approved paid leave requests for the specific year
  SELECT COALESCE(SUM(
    CASE
      WHEN lr.type = 'paid' THEN lr.working_days
      ELSE 0
    END
  ), 0)
  INTO v_used_days
  FROM leave_requests lr
  WHERE lr.user_id = p_user_id
    AND lr.status = 'approved'
    AND EXTRACT(YEAR FROM lr.start_date) = v_year;

  RETURN v_used_days;
END;
$$ LANGUAGE plpgsql STABLE;

-- 13. Create a scheduled reset function for cron/edge functions
CREATE OR REPLACE FUNCTION scheduled_yearly_reset()
RETURNS JSONB AS $$
DECLARE
  v_current_year INTEGER;
  v_reset_count INTEGER;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Trigger update on all profiles needing reset
  WITH updated AS (
    UPDATE profiles
    SET updated_at = NOW()
    WHERE current_year IS NULL OR current_year < v_current_year
    RETURNING id
  )
  SELECT COUNT(*) INTO v_reset_count FROM updated;

  RETURN jsonb_build_object(
    'success', true,
    'reset_count', v_reset_count,
    'year', v_current_year,
    'timestamp', NOW()
  );
END;
$$ LANGUAGE plpgsql;

-- 14. Add unique constraint to prevent duplicate history entries
ALTER TABLE leave_balance_history
ADD CONSTRAINT unique_user_year UNIQUE (user_id, year);

-- 15. Initialize the system - set current year for all existing users
UPDATE profiles
SET
  current_year = EXTRACT(YEAR FROM CURRENT_DATE),
  year_start_date = DATE_TRUNC('year', CURRENT_DATE),
  carry_forward_days = 0
WHERE current_year IS NULL;

-- 16. Add comments for documentation
COMMENT ON TABLE leave_balance_history IS 'Historical record of yearly leave balances and resets';
COMMENT ON COLUMN profiles.current_year IS 'The year for which the current balance applies';
COMMENT ON COLUMN profiles.carry_forward_days IS 'Days carried forward from previous year';
COMMENT ON COLUMN profiles.year_start_date IS 'Start date of the current leave year';
COMMENT ON FUNCTION calculate_used_leave_days IS 'Calculates used leave days for a specific user and year';
COMMENT ON FUNCTION reset_yearly_leave_balance IS 'Resets leave balance for new year with optional carry forward';
COMMENT ON FUNCTION check_and_perform_yearly_reset IS 'Checks if yearly reset is needed and performs it';
COMMENT ON FUNCTION auto_reset_if_needed IS 'Automatically resets leave balance when profile is accessed in new year';
COMMENT ON FUNCTION get_profile_auto_reset IS 'Gets user profile with automatic yearly reset if needed';
COMMENT ON FUNCTION scheduled_yearly_reset IS 'Scheduled function to reset all users (for cron/edge functions)';
COMMENT ON VIEW current_year_leave_balance IS 'Current year leave balance summary for all users';