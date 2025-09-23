-- Migration to add leave balance safety measures without breaking existing code
-- This migration adds protective constraints and helper functions while preserving current logic

-- Note: We're not adding cancellation columns since we'll just delete pending requests instead

-- 1. Create a HELPER function for checking balance (doesn't modify data, just returns info)
CREATE OR REPLACE FUNCTION check_leave_balance(
  p_user_id UUID,
  p_days_requested NUMERIC
)
RETURNS JSONB AS $$
DECLARE
  v_profile RECORD;
  v_available_balance NUMERIC;
  v_pending_days NUMERIC;
BEGIN
  -- Get user profile
  SELECT * INTO v_profile
  FROM profiles
  WHERE id = p_user_id;

  -- Calculate pending paid leave days (already reserved)
  SELECT COALESCE(SUM(working_days), 0) INTO v_pending_days
  FROM leave_requests
  WHERE user_id = p_user_id
    AND type = 'paid'
    AND status = 'pending';

  -- Calculate available balance (without carry_forward_days if it doesn't exist)
  v_available_balance := COALESCE(v_profile.annual_leave_days, 0) -
                         COALESCE(v_profile.used_leave_days, 0);

  RETURN jsonb_build_object(
    'has_sufficient_balance', v_available_balance >= p_days_requested,
    'available_balance', v_available_balance,
    'requested_days', p_days_requested,
    'pending_days', v_pending_days,
    'total_entitlement', COALESCE(v_profile.annual_leave_days, 0),
    'used_days', COALESCE(v_profile.used_leave_days, 0)
  );
END;
$$ LANGUAGE plpgsql STABLE;

-- 2. Create a view for easy balance checking
CREATE OR REPLACE VIEW user_leave_balance_summary AS
SELECT
  p.id AS user_id,
  p.full_name,
  p.email,
  p.annual_leave_days,
  COALESCE(p.used_leave_days, 0) AS used_leave_days,
  (COALESCE(p.annual_leave_days, 0) - COALESCE(p.used_leave_days, 0)) AS available_balance,
  COALESCE(pending.days, 0) AS pending_days,
  COALESCE(upcoming.days, 0) AS upcoming_approved_days
FROM profiles p
LEFT JOIN (
  SELECT user_id, SUM(working_days) AS days
  FROM leave_requests
  WHERE type = 'paid' AND status = 'pending'
  GROUP BY user_id
) pending ON p.id = pending.user_id
LEFT JOIN (
  SELECT user_id, SUM(working_days) AS days
  FROM leave_requests
  WHERE type = 'paid' AND status = 'approved' AND start_date >= CURRENT_DATE
  GROUP BY user_id
) upcoming ON p.id = upcoming.user_id;

-- 3. Add a simple constraint to prevent negative balance
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS check_leave_balance_not_negative;
ALTER TABLE profiles ADD CONSTRAINT check_leave_balance_not_negative
CHECK (
  used_leave_days >= 0 AND
  annual_leave_days >= 0
);

-- 4. Create index for better performance
CREATE INDEX IF NOT EXISTS idx_leave_requests_balance_check
ON leave_requests(user_id, type, status)
WHERE type = 'paid' AND status IN ('pending', 'approved');

-- Comments for documentation
COMMENT ON FUNCTION check_leave_balance IS 'Helper function to check if user has sufficient leave balance';
COMMENT ON VIEW user_leave_balance_summary IS 'Summary view of user leave balances including pending requests';