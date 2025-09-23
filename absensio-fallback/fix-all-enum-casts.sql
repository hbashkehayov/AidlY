-- Fix for ALL enum type casting errors
-- Both 'type' and 'status' fields need proper enum casting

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
  v_status_text TEXT := 'pending';
  v_leave_type leave_type;
  v_status request_status;
BEGIN
  -- Validate and convert leave type to enum
  BEGIN
    v_leave_type := p_leave_type::leave_type;
  EXCEPTION
    WHEN invalid_text_representation THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', format('Invalid leave type: %s. Valid types are: paid, unpaid, sick, maternity, paternity, emergency', p_leave_type)
      );
  END;

  -- Set status based on leave type
  IF v_leave_type = 'sick' THEN
    v_status_text := 'approved';
  ELSE
    v_status_text := 'pending';
  END IF;

  -- Convert status to enum
  BEGIN
    v_status := v_status_text::request_status;
  EXCEPTION
    WHEN invalid_text_representation THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', format('Invalid status: %s. Valid statuses are: pending, approved, rejected', v_status_text)
      );
  END;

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

    -- Create the leave request using validated enums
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
      v_leave_type,        -- Already validated enum
      v_start_date,
      v_end_date,
      v_working_days,
      v_status,            -- Already validated enum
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
      'status', v_status_text
    );
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'link_id', v_link_id,
    'created_requests', v_created_requests
  );
END;
$$ LANGUAGE plpgsql;

-- Check what enum values exist for both types
SELECT 'leave_type enum values:' as info;
SELECT enumlabel as values
FROM pg_enum
WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'leave_type')
ORDER BY enumsortorder;

SELECT 'request_status enum values:' as info;
SELECT enumlabel as values
FROM pg_enum
WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'request_status')
ORDER BY enumsortorder;