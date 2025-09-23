-- Migration to add cross-year leave request support
-- This implements Option 1: Split Cross-Year Requests

-- 1. Create function to check multi-year balance for leave requests
CREATE OR REPLACE FUNCTION check_multi_year_leave_balance(
  p_user_id UUID,
  p_requests JSONB -- Array of {year: number, working_days: number}
)
RETURNS JSONB AS $$
DECLARE
  v_request JSONB;
  v_year INTEGER;
  v_working_days NUMERIC;
  v_current_year INTEGER;
  v_available_balance NUMERIC;
  v_annual_leave_days NUMERIC;
  v_used_leave_days NUMERIC;
  v_carry_forward_days NUMERIC;
  v_result JSONB := '[]'::jsonb;
  v_has_sufficient_balance BOOLEAN := true;
  v_total_requested NUMERIC := 0;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Get user's profile
  SELECT annual_leave_days, used_leave_days, carry_forward_days
  INTO v_annual_leave_days, v_used_leave_days, v_carry_forward_days
  FROM profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'has_sufficient_balance', false,
      'error', 'User not found',
      'year_checks', '[]'::jsonb
    );
  END IF;

  -- Check each year's balance
  FOR v_request IN SELECT * FROM jsonb_array_elements(p_requests)
  LOOP
    v_year := (v_request->>'year')::integer;
    v_working_days := (v_request->>'working_days')::numeric;
    v_total_requested := v_total_requested + v_working_days;

    IF v_year = v_current_year THEN
      -- Current year: use actual balance
      v_available_balance := v_annual_leave_days + COALESCE(v_carry_forward_days, 0) - v_used_leave_days;
    ELSIF v_year = v_current_year + 1 THEN
      -- Next year: use full annual allocation
      v_available_balance := v_annual_leave_days;
    ELSE
      -- Other years not supported
      v_available_balance := 0;
    END IF;

    -- Check if this year has sufficient balance
    IF v_working_days > v_available_balance THEN
      v_has_sufficient_balance := false;
    END IF;

    -- Add to result
    v_result := v_result || jsonb_build_object(
      'year', v_year,
      'requested_days', v_working_days,
      'available_balance', v_available_balance,
      'has_sufficient_balance', v_working_days <= v_available_balance
    );
  END LOOP;

  RETURN jsonb_build_object(
    'has_sufficient_balance', v_has_sufficient_balance,
    'total_requested', v_total_requested,
    'year_checks', v_result
  );
END;
$$ LANGUAGE plpgsql;

-- 2. Create function to create linked leave requests for cross-year spans
CREATE OR REPLACE FUNCTION create_linked_leave_requests(
  p_user_id UUID,
  p_leave_type TEXT,
  p_requests JSONB, -- Array of {year, start_date, end_date, working_days}
  p_note TEXT DEFAULT NULL,
  p_link_id UUID DEFAULT NULL -- Optional link ID to group requests
)
RETURNS JSONB AS $$
DECLARE
  v_request JSONB;
  v_link_id UUID;
  v_created_requests JSONB := '[]'::jsonb;
  v_request_id UUID;
  v_start_date DATE;
  v_end_date DATE;
  v_working_days NUMERIC;
  v_year INTEGER;
  v_status TEXT := 'pending';
BEGIN
  -- Generate link ID if not provided
  IF p_link_id IS NULL THEN
    v_link_id := gen_random_uuid();
  ELSE
    v_link_id := p_link_id;
  END IF;

  -- Auto-approve sick leave
  IF p_leave_type = 'sick' THEN
    v_status := 'approved';
  END IF;

  -- Create individual requests for each year
  FOR v_request IN SELECT * FROM jsonb_array_elements(p_requests)
  LOOP
    v_year := (v_request->>'year')::integer;
    v_start_date := (v_request->>'start_date')::date;
    v_end_date := (v_request->>'end_date')::date;
    v_working_days := (v_request->>'working_days')::numeric;

    -- Create the leave request
    INSERT INTO leave_requests (
      user_id,
      type,
      start_date,
      end_date,
      working_days,
      status,
      note,
      metadata
    ) VALUES (
      p_user_id,
      p_leave_type::leave_type,
      v_start_date,
      v_end_date,
      v_working_days,
      v_status,
      p_note,
      jsonb_build_object(
        'is_cross_year_request', true,
        'cross_year_link_id', v_link_id,
        'request_year', v_year,
        'created_at', NOW()
      )
    ) RETURNING id INTO v_request_id;

    -- Add to results
    v_created_requests := v_created_requests || jsonb_build_object(
      'id', v_request_id,
      'year', v_year,
      'start_date', v_start_date,
      'end_date', v_end_date,
      'working_days', v_working_days,
      'status', v_status
    );
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'link_id', v_link_id,
    'created_requests', v_created_requests
  );
END;
$$ LANGUAGE plpgsql;

-- 3. Create function to update leave balances for multi-year requests
CREATE OR REPLACE FUNCTION update_multi_year_leave_balances(
  p_user_id UUID,
  p_requests JSONB -- Array of {year, working_days, leave_type}
)
RETURNS JSONB AS $$
DECLARE
  v_request JSONB;
  v_year INTEGER;
  v_working_days NUMERIC;
  v_leave_type TEXT;
  v_current_year INTEGER;
  v_current_used_days NUMERIC;
  v_updated_years JSONB := '[]'::jsonb;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Process each year's balance update
  FOR v_request IN SELECT * FROM jsonb_array_elements(p_requests)
  LOOP
    v_year := (v_request->>'year')::integer;
    v_working_days := (v_request->>'working_days')::numeric;
    v_leave_type := v_request->>'leave_type';

    -- Only update balance for paid leave
    IF v_leave_type = 'paid' THEN
      IF v_year = v_current_year THEN
        -- Update current year balance
        SELECT used_leave_days INTO v_current_used_days
        FROM profiles
        WHERE id = p_user_id;

        UPDATE profiles
        SET used_leave_days = v_current_used_days + v_working_days,
            updated_at = NOW()
        WHERE id = p_user_id;

        v_updated_years := v_updated_years || jsonb_build_object(
          'year', v_year,
          'days_deducted', v_working_days,
          'updated', true
        );
      ELSIF v_year = v_current_year + 1 THEN
        -- For next year, we'll handle this during yearly reset
        -- For now, just log that it's a future year request
        v_updated_years := v_updated_years || jsonb_build_object(
          'year', v_year,
          'days_deducted', v_working_days,
          'updated', false,
          'note', 'Future year - will be handled during yearly reset'
        );
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'updated_years', v_updated_years
  );
END;
$$ LANGUAGE plpgsql;

-- 4. Add index for cross-year request linking
CREATE INDEX IF NOT EXISTS idx_leave_requests_cross_year_link
ON leave_requests USING GIN ((metadata->'cross_year_link_id'));

-- 5. Create view for linked cross-year requests
CREATE OR REPLACE VIEW cross_year_leave_requests AS
SELECT
  lr.id,
  lr.user_id,
  lr.type,
  lr.start_date,
  lr.end_date,
  lr.working_days,
  lr.status,
  lr.note,
  lr.created_at,
  lr.metadata->>'cross_year_link_id' as link_id,
  (lr.metadata->>'request_year')::integer as request_year,
  p.full_name,
  p.email
FROM leave_requests lr
JOIN profiles p ON lr.user_id = p.id
WHERE lr.metadata->>'is_cross_year_request' = 'true'
ORDER BY lr.metadata->>'cross_year_link_id', (lr.metadata->>'request_year')::integer;

-- 6. Add RLS policies for cross-year requests
-- Users can view their own cross-year requests
CREATE POLICY "Users can view own cross-year requests"
ON leave_requests FOR SELECT
USING (
  auth.uid() = user_id
  AND metadata->>'is_cross_year_request' = 'true'
);

-- Managers can view cross-year requests for their team members
CREATE POLICY "Managers can view team cross-year requests"
ON leave_requests FOR SELECT
USING (
  metadata->>'is_cross_year_request' = 'true'
  AND EXISTS (
    SELECT 1 FROM profiles p1, profiles p2
    WHERE p1.id = auth.uid()
    AND p2.id = leave_requests.user_id
    AND (
      p1.role IN ('admin', 'accountant') OR
      (p1.role = 'team_leader' AND p1.team_id = p2.team_id)
    )
  )
);

-- 7. Enhanced yearly reset function to handle cross-year requests (SAFE VERSION)
CREATE OR REPLACE FUNCTION reset_yearly_leave_balance_with_cross_year(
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
  v_future_year_deductions NUMERIC := 0;
  v_used_days_previous NUMERIC := 0;
  v_carry_forward_calc NUMERIC := 0;
  v_errors TEXT[] := '{}';
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);
  v_previous_year := v_current_year - 1;

  -- Validate inputs
  IF p_carry_forward_days < 0 OR p_carry_forward_days > 10 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid carry forward days. Must be between 0 and 10.',
      'reset_count', 0
    );
  END IF;

  -- If specific user_id provided, reset only that user
  IF p_user_id IS NOT NULL THEN
    SELECT * INTO v_user FROM profiles WHERE id = p_user_id;

    IF v_user IS NULL THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'User not found',
        'reset_count', 0
      );
    END IF;

    BEGIN -- Transaction block for individual user reset
      -- Safely calculate used days for previous year
      v_used_days_previous := COALESCE(calculate_used_leave_days(v_user.id, v_previous_year), 0);

      -- Validate cross-year requests affecting the new year
      SELECT COALESCE(SUM(lr.working_days), 0) INTO v_future_year_deductions
      FROM leave_requests lr
      WHERE lr.user_id = v_user.id
        AND lr.type = 'paid'
        AND lr.status = 'approved'
        AND lr.metadata->>'is_cross_year_request' = 'true'
        AND (lr.metadata->>'request_year')::integer = v_current_year
        AND lr.working_days > 0 -- Safety check
        AND lr.working_days <= 365; -- Reasonable upper bound

      -- Validate future year deductions don't exceed annual allowance
      IF v_future_year_deductions > COALESCE(v_user.annual_leave_days, 25) THEN
        RETURN jsonb_build_object(
          'success', false,
          'error', format('Cross-year deductions (%s) exceed annual allowance (%s)',
                         v_future_year_deductions, v_user.annual_leave_days),
          'reset_count', 0
        );
      END IF;

      -- Archive previous year's balance
      INSERT INTO leave_balance_history (
        user_id, year, annual_leave_days, used_leave_days,
        carry_forward_days, final_balance, reset_by, reset_type
      )
      VALUES (
        v_user.id,
        v_previous_year,
        COALESCE(v_user.annual_leave_days, 0),
        v_used_days_previous,
        COALESCE(v_user.carry_forward_days, 0),
        COALESCE(v_user.annual_leave_days, 0) - v_used_days_previous + COALESCE(v_user.carry_forward_days, 0),
        p_reset_by,
        CASE WHEN p_reset_by IS NULL THEN 'automatic' ELSE 'manual' END
      );

      -- Calculate safe carry forward
      v_carry_forward_calc := LEAST(COALESCE(p_carry_forward_days, 0), 5);

      -- Reset user's balance for new year, accounting for cross-year requests
      UPDATE profiles
      SET
        used_leave_days = v_future_year_deductions,
        carry_forward_days = v_carry_forward_calc,
        current_year = v_current_year,
        year_start_date = DATE_TRUNC('year', CURRENT_DATE),
        updated_at = NOW()
      WHERE id = v_user.id;

      -- Log cross-year adjustments in audit trail
      IF v_future_year_deductions > 0 THEN
        INSERT INTO leave_balance_audit (
          user_id,
          old_value,
          new_value,
          change_reason,
          changed_by
        ) VALUES (
          v_user.id,
          '0',
          v_future_year_deductions::text,
          format('Yearly reset: Applied %s days from cross-year requests', v_future_year_deductions),
          p_reset_by
        );
      END IF;

      v_reset_count := 1;

    EXCEPTION
      WHEN OTHERS THEN
        RETURN jsonb_build_object(
          'success', false,
          'error', format('Reset failed for user %s: %s', v_user.id, SQLERRM),
          'reset_count', 0
        );
    END;

    v_result := jsonb_build_object(
      'success', true,
      'reset_count', v_reset_count,
      'user_id', p_user_id,
      'cross_year_deductions', v_future_year_deductions,
      'new_year', v_current_year
    );
  ELSE
    -- Reset all users (mass reset) - SAFE VERSION
    FOR v_user IN SELECT * FROM profiles WHERE current_year < v_current_year
    LOOP
      BEGIN -- Individual transaction block for each user
        -- Safely calculate used days for previous year
        v_used_days_previous := COALESCE(calculate_used_leave_days(v_user.id, v_user.current_year), 0);

        -- Validate cross-year requests for this user
        SELECT COALESCE(SUM(lr.working_days), 0) INTO v_future_year_deductions
        FROM leave_requests lr
        WHERE lr.user_id = v_user.id
          AND lr.type = 'paid'
          AND lr.status = 'approved'
          AND lr.metadata->>'is_cross_year_request' = 'true'
          AND (lr.metadata->>'request_year')::integer = v_current_year
          AND lr.working_days > 0 -- Safety check
          AND lr.working_days <= 365; -- Reasonable upper bound

        -- Skip user if cross-year deductions are unreasonable
        IF v_future_year_deductions > COALESCE(v_user.annual_leave_days, 25) THEN
          v_errors := v_errors || format('User %s: Cross-year deductions (%s) exceed annual allowance (%s)',
                                        v_user.id, v_future_year_deductions, v_user.annual_leave_days);
          CONTINUE;
        END IF;

        -- Archive previous year's balance
        INSERT INTO leave_balance_history (
          user_id, year, annual_leave_days, used_leave_days,
          carry_forward_days, final_balance, reset_by, reset_type
        )
        VALUES (
          v_user.id,
          COALESCE(v_user.current_year, v_previous_year),
          COALESCE(v_user.annual_leave_days, 0),
          v_used_days_previous,
          COALESCE(v_user.carry_forward_days, 0),
          COALESCE(v_user.annual_leave_days, 0) - v_used_days_previous + COALESCE(v_user.carry_forward_days, 0),
          p_reset_by,
          'automatic'
        );

        -- Calculate safe carry forward
        v_carry_forward_calc := LEAST(
          GREATEST(
            COALESCE(v_user.annual_leave_days, 0) - v_used_days_previous,
            0
          ),
          5
        );

        -- Reset user's balance
        UPDATE profiles
        SET
          used_leave_days = v_future_year_deductions,
          carry_forward_days = v_carry_forward_calc,
          current_year = v_current_year,
          year_start_date = DATE_TRUNC('year', CURRENT_DATE),
          updated_at = NOW()
        WHERE id = v_user.id;

        -- Log cross-year adjustments
        IF v_future_year_deductions > 0 THEN
          INSERT INTO leave_balance_audit (
            user_id,
            old_value,
            new_value,
            change_reason,
            changed_by
          ) VALUES (
            v_user.id,
            '0',
            v_future_year_deductions::text,
            format('Yearly reset: Applied %s days from cross-year requests', v_future_year_deductions),
            p_reset_by
          );
        END IF;

        v_reset_count := v_reset_count + 1;

      EXCEPTION
        WHEN OTHERS THEN
          v_errors := v_errors || format('User %s reset failed: %s', v_user.id, SQLERRM);
          CONTINUE; -- Skip this user but continue with others
      END;
    END LOOP;

    v_result := jsonb_build_object(
      'success', true,
      'reset_count', v_reset_count,
      'new_year', v_current_year,
      'errors', CASE WHEN array_length(v_errors, 1) > 0 THEN v_errors ELSE '[]'::text[] END,
      'has_errors', array_length(v_errors, 1) > 0
    );
  END IF;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

-- 8. Add comments for documentation
COMMENT ON FUNCTION check_multi_year_leave_balance IS 'Validates leave balance across multiple years for cross-year requests';
COMMENT ON FUNCTION create_linked_leave_requests IS 'Creates linked leave requests for cross-year spans (Option 1 implementation)';
COMMENT ON FUNCTION update_multi_year_leave_balances IS 'Updates leave balances for approved multi-year requests';
COMMENT ON FUNCTION reset_yearly_leave_balance_with_cross_year IS 'Enhanced yearly reset that handles cross-year leave request deductions';
COMMENT ON VIEW cross_year_leave_requests IS 'View showing all cross-year leave requests with linking information';