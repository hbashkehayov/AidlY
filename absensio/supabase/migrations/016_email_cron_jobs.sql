-- Create email_logs table to track sent emails
CREATE TABLE IF NOT EXISTS email_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    to TEXT NOT NULL,
    subject TEXT NOT NULL,
    template TEXT,
    status TEXT DEFAULT 'pending',
    resend_id TEXT,
    error TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for email_logs (if they don't exist)
CREATE INDEX IF NOT EXISTS idx_email_logs_created_at ON email_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_logs_status ON email_logs(status);
CREATE INDEX IF NOT EXISTS idx_email_logs_template ON email_logs(template);

-- Install pg_cron extension if not exists
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Grant usage to postgres user
GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres;

-- Unschedule existing jobs if they exist
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'daily-absence-report') THEN
        PERFORM cron.unschedule('daily-absence-report');
    END IF;
END $$;

-- Schedule daily absence report (every day at 8:00 AM)
SELECT cron.schedule(
    'daily-absence-report',
    '0 8 * * *',
    $$
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/daily-absence-report',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
        ),
        body := '{}'::jsonb
    );
    $$
);

-- Unschedule all existing jobs before recreating
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'upcoming-leave-reminder') THEN
        PERFORM cron.unschedule('upcoming-leave-reminder');
    END IF;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'leave-ending-reminder') THEN
        PERFORM cron.unschedule('leave-ending-reminder');
    END IF;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'leave-expiring-reminder') THEN
        PERFORM cron.unschedule('leave-expiring-reminder');
    END IF;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'monthly-report') THEN
        PERFORM cron.unschedule('monthly-report');
    END IF;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'attendance-reminder') THEN
        PERFORM cron.unschedule('attendance-reminder');
    END IF;
END $$;

-- Schedule upcoming leave reminder (every day at 9:00 AM - checks for leaves starting in 3 days)
SELECT cron.schedule(
    'upcoming-leave-reminder',
    '0 9 * * *',
    $$
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/upcoming-leave-reminder',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
        ),
        body := '{}'::jsonb
    );
    $$
);

-- Schedule leave ending reminder (every day at 5:00 PM - checks for leaves ending tomorrow)
SELECT cron.schedule(
    'leave-ending-reminder',
    '0 17 * * *',
    $$
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/leave-ending-reminder',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
        ),
        body := '{}'::jsonb
    );
    $$
);

-- Schedule leave expiring reminder (every Monday at 10:00 AM during December)
SELECT cron.schedule(
    'leave-expiring-reminder',
    '0 10 * 12 1',
    $$
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/leave-expiring-reminder',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
        ),
        body := '{}'::jsonb
    );
    $$
);

-- Schedule monthly report (first day of each month at 9:00 AM)
SELECT cron.schedule(
    'monthly-report',
    '0 9 1 * *',
    $$
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/monthly-report',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
        ),
        body := '{}'::jsonb
    );
    $$
);

-- Schedule attendance reminder (weekdays at 9:00 AM)
SELECT cron.schedule(
    'attendance-reminder',
    '0 9 * * 1-5',
    $$
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/attendance-reminder',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
        ),
        body := '{}'::jsonb
    );
    $$
);

-- Create function to manually trigger email functions (for testing)
CREATE OR REPLACE FUNCTION trigger_email_function(function_name TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    result JSONB;
BEGIN
    CASE function_name
        WHEN 'daily-absence-report' THEN
            SELECT net.http_post(
                url := current_setting('app.settings.supabase_url') || '/functions/v1/daily-absence-report',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
                ),
                body := '{}'::jsonb
            ) INTO result;
        WHEN 'upcoming-leave-reminder' THEN
            SELECT net.http_post(
                url := current_setting('app.settings.supabase_url') || '/functions/v1/upcoming-leave-reminder',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
                ),
                body := '{}'::jsonb
            ) INTO result;
        WHEN 'leave-ending-reminder' THEN
            SELECT net.http_post(
                url := current_setting('app.settings.supabase_url') || '/functions/v1/leave-ending-reminder',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
                ),
                body := '{}'::jsonb
            ) INTO result;
        WHEN 'leave-expiring-reminder' THEN
            SELECT net.http_post(
                url := current_setting('app.settings.supabase_url') || '/functions/v1/leave-expiring-reminder',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
                ),
                body := '{}'::jsonb
            ) INTO result;
        WHEN 'monthly-report' THEN
            SELECT net.http_post(
                url := current_setting('app.settings.supabase_url') || '/functions/v1/monthly-report',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
                ),
                body := '{}'::jsonb
            ) INTO result;
        WHEN 'attendance-reminder' THEN
            SELECT net.http_post(
                url := current_setting('app.settings.supabase_url') || '/functions/v1/attendance-reminder',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || current_setting('app.settings.supabase_service_role_key')
                ),
                body := '{}'::jsonb
            ) INTO result;
        ELSE
            result := jsonb_build_object('error', 'Unknown function name');
    END CASE;
    
    RETURN result;
END;
$$;

-- Grant execute permission to authenticated users for testing
GRANT EXECUTE ON FUNCTION trigger_email_function(TEXT) TO authenticated;

-- Create or replace view to see scheduled cron jobs
CREATE OR REPLACE VIEW scheduled_email_jobs AS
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
WHERE jobname LIKE '%reminder%' 
   OR jobname LIKE '%report%'
ORDER BY jobname;