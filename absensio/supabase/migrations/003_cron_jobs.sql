-- Enable pg_cron extension for scheduled jobs
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Grant usage on cron schema to postgres
GRANT USAGE ON SCHEMA cron TO postgres;

-- Schedule daily leave reminder checks (runs every day at 9:00 AM)
SELECT cron.schedule(
    'daily-leave-reminders',
    '0 9 * * *', -- Cron expression: 9:00 AM every day
    $$
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/leave-reminders',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
        ),
        body := jsonb_build_object('trigger', 'scheduled')
    );
    $$
);

-- Schedule email queue processor (runs every 5 minutes)
SELECT cron.schedule(
    'process-email-queue',
    '*/5 * * * *', -- Every 5 minutes
    $$
    UPDATE email_logs 
    SET status = 'processing', 
        updated_at = NOW()
    WHERE status = 'queued' 
    AND created_at >= NOW() - INTERVAL '24 hours'
    LIMIT 10;
    $$
);

-- Schedule year-end leave reset (runs on January 1st at midnight)
SELECT cron.schedule(
    'annual-leave-reset',
    '0 0 1 1 *', -- January 1st at midnight
    $$
    -- Reset used leave days for all employees
    UPDATE profiles 
    SET used_leave_days = 0,
        updated_at = NOW()
    WHERE role IN ('employee', 'team_leader');
    
    -- Archive previous year's leave requests
    UPDATE leave_requests
    SET metadata = jsonb_set(
        COALESCE(metadata, '{}'::jsonb),
        '{archived_year}',
        to_jsonb(EXTRACT(YEAR FROM CURRENT_DATE - INTERVAL '1 day'))
    )
    WHERE EXTRACT(YEAR FROM start_date) < EXTRACT(YEAR FROM CURRENT_DATE);
    
    -- Log the reset
    INSERT INTO email_logs (to, subject, template, status, metadata)
    VALUES (
        'admin@company.com',
        'Annual Leave Reset Completed',
        'system_notification',
        'sent',
        jsonb_build_object(
            'reset_date', CURRENT_DATE,
            'employees_reset', (SELECT COUNT(*) FROM profiles WHERE role IN ('employee', 'team_leader'))
        )
    );
    $$
);

-- Schedule monthly summary reports (runs on the 1st of each month at 8:00 AM)
SELECT cron.schedule(
    'monthly-summary-reports',
    '0 8 1 * *', -- 1st of each month at 8:00 AM
    $$
    INSERT INTO email_logs (to, subject, template, status, metadata)
    SELECT 
        email,
        'Monthly Leave Summary - ' || TO_CHAR(CURRENT_DATE - INTERVAL '1 day', 'Month YYYY'),
        'monthly_summary',
        'queued',
        jsonb_build_object(
            'month', EXTRACT(MONTH FROM CURRENT_DATE - INTERVAL '1 day'),
            'year', EXTRACT(YEAR FROM CURRENT_DATE - INTERVAL '1 day'),
            'employee_id', id,
            'stats', (
                SELECT jsonb_build_object(
                    'total_days_taken', COUNT(DISTINCT DATE(generate_series(start_date, end_date, '1 day'::interval))),
                    'paid_leaves', COUNT(*) FILTER (WHERE type = 'paid'),
                    'unpaid_leaves', COUNT(*) FILTER (WHERE type = 'unpaid'),
                    'sick_leaves', COUNT(*) FILTER (WHERE type = 'sick')
                )
                FROM leave_requests
                WHERE user_id = profiles.id
                AND status = 'approved'
                AND start_date >= DATE_TRUNC('month', CURRENT_DATE - INTERVAL '1 day')
                AND start_date < DATE_TRUNC('month', CURRENT_DATE)
            )
        )
    FROM profiles
    WHERE role IN ('employee', 'team_leader', 'admin', 'accountant');
    $$
);

-- Schedule cleanup of old email logs (runs daily at 2:00 AM, keeps last 90 days)
SELECT cron.schedule(
    'cleanup-old-logs',
    '0 2 * * *', -- 2:00 AM every day
    $$
    DELETE FROM email_logs 
    WHERE created_at < CURRENT_DATE - INTERVAL '90 days';
    $$
);

-- Create a function to manually trigger notifications (useful for testing)
CREATE OR REPLACE FUNCTION trigger_leave_reminders()
RETURNS jsonb AS $$
DECLARE
    v_result jsonb;
BEGIN
    -- Call the leave reminders Edge Function
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/leave-reminders',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
        ),
        body := jsonb_build_object('trigger', 'manual')
    ) INTO v_result;
    
    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create a view to monitor cron job status
CREATE OR REPLACE VIEW cron_job_status AS
SELECT 
    jobname,
    schedule,
    command,
    nodename,
    nodeport,
    database,
    username,
    active
FROM cron.job
ORDER BY jobname;

-- Grant select on the view to authenticated users
GRANT SELECT ON cron_job_status TO authenticated;