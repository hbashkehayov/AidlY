-- Migration 002: Notification Triggers and Functions (SAFE VERSION)
-- This version checks for existing objects before creating them

-- Create function to notify accountant when sick note is uploaded
CREATE OR REPLACE FUNCTION notify_sick_note_upload()
RETURNS TRIGGER AS $$
DECLARE
    v_employee_name TEXT;
    v_employee_email TEXT;
    v_accountant RECORD;
BEGIN
    -- Get employee details
    SELECT full_name, email INTO v_employee_name, v_employee_email
    FROM profiles
    WHERE id = NEW.user_id;

    -- Log the sick note upload event
    INSERT INTO email_logs (
        to, 
        subject, 
        template, 
        status, 
        metadata
    ) VALUES (
        'accountant@company.com',
        'New Sick Note Uploaded',
        'sick_note_uploaded',
        'pending',
        jsonb_build_object(
            'employee_name', v_employee_name,
            'employee_email', v_employee_email,
            'start_date', NEW.start_date,
            'end_date', NEW.end_date,
            'file_url', NEW.file_url
        )
    );

    -- Notify all accountants
    FOR v_accountant IN 
        SELECT email, full_name 
        FROM profiles 
        WHERE role = 'accountant'
    LOOP
        -- In production, this would trigger an actual email send
        -- For now, we're logging it for the email service to pick up
        INSERT INTO email_logs (
            to,
            subject,
            template,
            status,
            metadata
        ) VALUES (
            v_accountant.email,
            'New Sick Note: ' || COALESCE(v_employee_name, v_employee_email),
            'sick_note_notification',
            'queued',
            jsonb_build_object(
                'accountant_name', v_accountant.full_name,
                'employee_name', v_employee_name,
                'start_date', NEW.start_date,
                'end_date', NEW.end_date
            )
        );
    END LOOP;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for sick note uploads (drop first to avoid duplicates)
DROP TRIGGER IF EXISTS on_sick_note_uploaded ON sick_notes;
CREATE TRIGGER on_sick_note_uploaded
    AFTER INSERT ON sick_notes
    FOR EACH ROW EXECUTE FUNCTION notify_sick_note_upload();

-- Create function to update used leave days when leave is approved
CREATE OR REPLACE FUNCTION update_leave_balance_on_approval()
RETURNS TRIGGER AS $$
DECLARE
    v_requested_days INTEGER;
BEGIN
    -- Only process if status changed from pending to approved
    IF OLD.status = 'pending' AND NEW.status = 'approved' AND NEW.type = 'paid' THEN
        -- Calculate requested days
        v_requested_days := NEW.end_date - NEW.start_date + 1;
        
        -- Update user's leave balance
        UPDATE profiles
        SET used_leave_days = used_leave_days + v_requested_days
        WHERE id = NEW.user_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for leave approval (drop first to avoid duplicates)
DROP TRIGGER IF EXISTS on_leave_approved ON leave_requests;
CREATE TRIGGER on_leave_approved
    AFTER UPDATE ON leave_requests
    FOR EACH ROW EXECUTE FUNCTION update_leave_balance_on_approval();

-- Create function to validate team leave limits before approval
CREATE OR REPLACE FUNCTION validate_team_leave_limit()
RETURNS TRIGGER AS $$
DECLARE
    v_team_id UUID;
    v_max_on_leave INTEGER;
    v_current_on_leave INTEGER;
BEGIN
    -- Only check when approving
    IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
        -- Get user's team
        SELECT team_id INTO v_team_id
        FROM profiles
        WHERE id = NEW.user_id;
        
        IF v_team_id IS NOT NULL THEN
            -- Get team's max allowed on leave
            SELECT max_on_leave INTO v_max_on_leave
            FROM teams
            WHERE id = v_team_id;
            
            -- Count current approved leaves for the team during this period
            SELECT COUNT(DISTINCT lr.user_id) INTO v_current_on_leave
            FROM leave_requests lr
            JOIN profiles p ON lr.user_id = p.id
            WHERE p.team_id = v_team_id
            AND lr.status = 'approved'
            AND lr.id != NEW.id  -- Exclude current request
            AND lr.start_date <= NEW.end_date
            AND lr.end_date >= NEW.start_date;
            
            -- Check if limit would be exceeded
            IF v_current_on_leave >= v_max_on_leave THEN
                RAISE EXCEPTION 'Team leave limit exceeded. Maximum % people can be on leave during this period.', v_max_on_leave;
            END IF;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for team leave limit validation (drop first to avoid duplicates)
DROP TRIGGER IF EXISTS validate_team_leave_before_approval ON leave_requests;
CREATE TRIGGER validate_team_leave_before_approval
    BEFORE UPDATE ON leave_requests
    FOR EACH ROW EXECUTE FUNCTION validate_team_leave_limit();

-- Create a view for currently absent employees (for daily reports)
CREATE OR REPLACE VIEW currently_absent AS
SELECT 
    p.id as employee_id,
    p.full_name as employee_name,
    p.email as employee_email,
    t.name as team_name,
    lr.type as leave_type,
    lr.start_date,
    lr.end_date,
    lr.note,
    CASE 
        WHEN lr.type = 'paid' THEN 'Платен отпуск'
        WHEN lr.type = 'unpaid' THEN 'Неплатен отпуск'
        WHEN lr.type = 'sick' THEN 'Болничен'
    END as leave_type_bg
FROM leave_requests lr
JOIN profiles p ON lr.user_id = p.id
LEFT JOIN teams t ON p.team_id = t.id
WHERE lr.status = 'approved'
AND lr.start_date <= CURRENT_DATE
AND lr.end_date >= CURRENT_DATE
ORDER BY t.name, p.full_name;

-- Create a view for upcoming leaves (next 7 days)
CREATE OR REPLACE VIEW upcoming_leaves AS
SELECT 
    p.id as employee_id,
    p.full_name as employee_name,
    p.email as employee_email,
    t.name as team_name,
    t.team_leader_id,
    lr.type as leave_type,
    lr.start_date,
    lr.end_date,
    lr.start_date - CURRENT_DATE as days_until_start,
    CASE 
        WHEN lr.type = 'paid' THEN 'Платен отпуск'
        WHEN lr.type = 'unpaid' THEN 'Неплатен отпуск'
        WHEN lr.type = 'sick' THEN 'Болничен'
    END as leave_type_bg
FROM leave_requests lr
JOIN profiles p ON lr.user_id = p.id
LEFT JOIN teams t ON p.team_id = t.id
WHERE lr.status = 'approved'
AND lr.start_date > CURRENT_DATE
AND lr.start_date <= CURRENT_DATE + INTERVAL '7 days'
ORDER BY lr.start_date, t.name, p.full_name;

-- Create a function to get leave statistics for a user
CREATE OR REPLACE FUNCTION get_user_leave_stats(p_user_id UUID)
RETURNS TABLE (
    total_annual_days INTEGER,
    used_days INTEGER,
    remaining_days INTEGER,
    pending_requests INTEGER,
    approved_this_year INTEGER,
    days_until_year_end INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        p.annual_leave_days as total_annual_days,
        p.used_leave_days as used_days,
        p.annual_leave_days - p.used_leave_days as remaining_days,
        COALESCE(COUNT(lr_pending.id), 0)::INTEGER as pending_requests,
        COALESCE(COUNT(lr_approved.id), 0)::INTEGER as approved_this_year,
        (DATE_TRUNC('year', CURRENT_DATE) + INTERVAL '1 year' - INTERVAL '1 day' - CURRENT_DATE)::INTEGER as days_until_year_end
    FROM profiles p
    LEFT JOIN leave_requests lr_pending 
        ON p.id = lr_pending.user_id 
        AND lr_pending.status = 'pending'
    LEFT JOIN leave_requests lr_approved 
        ON p.id = lr_approved.user_id 
        AND lr_approved.status = 'approved'
        AND EXTRACT(YEAR FROM lr_approved.start_date) = EXTRACT(YEAR FROM CURRENT_DATE)
    WHERE p.id = p_user_id
    GROUP BY p.annual_leave_days, p.used_leave_days;
END;
$$ LANGUAGE plpgsql;

-- Add indexes for better query performance (IF NOT EXISTS for safety)
CREATE INDEX IF NOT EXISTS idx_email_logs_status ON email_logs(status);
CREATE INDEX IF NOT EXISTS idx_email_logs_template ON email_logs(template);
CREATE INDEX IF NOT EXISTS idx_leave_requests_approved_dates ON leave_requests(start_date, end_date) WHERE status = 'approved';

-- Success message
DO $$
BEGIN
    RAISE NOTICE 'Migration 002_notification_triggers completed successfully!';
END $$;