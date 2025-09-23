-- Simplified version to avoid subquery issues
CREATE OR REPLACE FUNCTION create_linked_leave_requests(
  p_user_id UUID,
  p_leave_type TEXT,
  p_requests JSONB,
  p_note TEXT DEFAULT NULL,
  p_link_id UUID DEFAULT NULL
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
BEGIN
  -- Generate link ID if not provided
  IF p_link_id IS NULL THEN
    v_link_id := gen_random_uuid();
  ELSE
    v_link_id := p_link_id;
  END IF;

  -- Create individual requests for each year
  FOR v_request IN SELECT * FROM jsonb_array_elements(p_requests)
  LOOP
    v_year := (v_request->>'year')::integer;
    v_start_date := (v_request->>'start_date')::date;
    v_end_date := (v_request->>'end_date')::date;
    v_working_days := (v_request->>'working_days')::numeric;

    -- Create the leave request with explicit casts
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
      CASE
        WHEN p_leave_type = 'sick' THEN 'approved'::request_status
        ELSE 'pending'::request_status
      END,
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
      'status', CASE WHEN p_leave_type = 'sick' THEN 'approved' ELSE 'pending' END
    );
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'link_id', v_link_id,
    'created_requests', v_created_requests
  );
END;
$$ LANGUAGE plpgsql;