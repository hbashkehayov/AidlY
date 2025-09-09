-- Performance Optimizations and Additional Indexes
-- This migration adds indexes, views, and optimizations for better performance

-- =====================================================
-- INDEXES FOR BETTER QUERY PERFORMANCE
-- =====================================================

-- Leave requests indexes
CREATE INDEX IF NOT EXISTS idx_leave_requests_user_status ON leave_requests(user_id, status);
CREATE INDEX IF NOT EXISTS idx_leave_requests_date_range ON leave_requests(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_type_status ON leave_requests(type, status);
CREATE INDEX IF NOT EXISTS idx_leave_requests_approver_id ON leave_requests(approver_id) WHERE approver_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leave_requests_team_status ON leave_requests(user_id, status) INCLUDE (start_date, end_date, type, working_days);

-- Profiles indexes
CREATE INDEX IF NOT EXISTS idx_profiles_team_role ON profiles(team_id, role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_name_search ON profiles(full_name);

-- Teams indexes
CREATE INDEX IF NOT EXISTS idx_teams_leader ON teams(team_leader_id);

-- Attendance indexes
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance(user_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_date_status ON attendance(date, status);
CREATE INDEX IF NOT EXISTS idx_attendance_user_month ON attendance(user_id, EXTRACT(YEAR FROM date), EXTRACT(MONTH FROM date));
CREATE INDEX IF NOT EXISTS idx_attendance_check_times ON attendance(check_in, check_out) WHERE check_in IS NOT NULL AND check_out IS NOT NULL;

-- Sick notes indexes
CREATE INDEX IF NOT EXISTS idx_sick_notes_user_date ON sick_notes(user_id, start_date);
CREATE INDEX IF NOT EXISTS idx_sick_notes_date_range ON sick_notes(start_date, end_date);

-- Email logs indexes
CREATE INDEX IF NOT EXISTS idx_email_logs_created_at ON email_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_logs_template_status ON email_logs(template, status);
CREATE INDEX IF NOT EXISTS idx_email_logs_recipient ON email_logs("to");

-- =====================================================
-- MATERIALIZED VIEWS FOR COMPLEX QUERIES
-- =====================================================

-- Team leave summary view
CREATE MATERIALIZED VIEW IF NOT EXISTS team_leave_summary AS
SELECT 
    t.id as team_id,
    t.name as team_name,
    COUNT(p.id) as total_members,
    COUNT(p.id) as active_members,
    COALESCE(leave_stats.total_leave_requests, 0) as total_leave_requests,
    COALESCE(leave_stats.pending_requests, 0) as pending_requests,
    COALESCE(leave_stats.approved_requests, 0) as approved_requests,
    COALESCE(leave_stats.current_on_leave, 0) as current_on_leave,
    COALESCE(leave_stats.upcoming_leave, 0) as upcoming_leave
FROM teams t
LEFT JOIN profiles p ON p.team_id = t.id
LEFT JOIN (
    SELECT 
        p.team_id,
        COUNT(lr.id) as total_leave_requests,
        COUNT(CASE WHEN lr.status = 'pending' THEN 1 END) as pending_requests,
        COUNT(CASE WHEN lr.status = 'approved' THEN 1 END) as approved_requests,
        COUNT(CASE WHEN lr.status = 'approved' 
                   AND lr.start_date <= CURRENT_DATE 
                   AND lr.end_date >= CURRENT_DATE THEN 1 END) as current_on_leave,
        COUNT(CASE WHEN lr.status = 'approved' 
                   AND lr.start_date > CURRENT_DATE 
                   AND lr.start_date <= CURRENT_DATE + INTERVAL '30 days' THEN 1 END) as upcoming_leave
    FROM leave_requests lr
    JOIN profiles p ON p.id = lr.user_id
    WHERE lr.created_at >= CURRENT_DATE - INTERVAL '1 year'
    GROUP BY p.team_id
) leave_stats ON leave_stats.team_id = t.id
GROUP BY t.id, t.name, leave_stats.total_leave_requests, leave_stats.pending_requests, 
         leave_stats.approved_requests, leave_stats.current_on_leave, leave_stats.upcoming_leave;

-- Create index on materialized view
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_leave_summary_team_id ON team_leave_summary(team_id);

-- Monthly attendance summary view
CREATE MATERIALIZED VIEW IF NOT EXISTS monthly_attendance_summary AS
SELECT 
    p.id as user_id,
    p.full_name,
    p.team_id,
    t.name as team_name,
    EXTRACT(YEAR FROM a.date) as year,
    EXTRACT(MONTH FROM a.date) as month,
    COUNT(a.id) as total_days,
    COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_days,
    COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as absent_days,
    COUNT(CASE WHEN a.status = 'late' THEN 1 END) as late_days,
    COUNT(CASE WHEN a.status = 'leave' THEN 1 END) as leave_days,
    ROUND(
        AVG(
            CASE WHEN a.check_in IS NOT NULL AND a.check_out IS NOT NULL 
            THEN EXTRACT(EPOCH FROM (a.check_out - a.check_in))/3600 
            END
        ), 2
    ) as avg_hours_per_day,
    SUM(
        CASE WHEN a.check_in IS NOT NULL AND a.check_out IS NOT NULL 
        THEN EXTRACT(EPOCH FROM (a.check_out - a.check_in))/3600 
        ELSE 0 END
    ) as total_hours
FROM profiles p
JOIN teams t ON t.id = p.team_id
LEFT JOIN attendance a ON a.user_id = p.id
AND a.date >= CURRENT_DATE - INTERVAL '2 years'
GROUP BY p.id, p.full_name, p.team_id, t.name, 
         EXTRACT(YEAR FROM a.date), EXTRACT(MONTH FROM a.date);

-- Create indexes on monthly attendance summary
CREATE INDEX IF NOT EXISTS idx_monthly_attendance_user_period ON monthly_attendance_summary(user_id, year, month);
CREATE INDEX IF NOT EXISTS idx_monthly_attendance_team_period ON monthly_attendance_summary(team_id, year, month);

-- Leave balance summary view
CREATE MATERIALIZED VIEW IF NOT EXISTS user_leave_balance AS
SELECT 
    p.id as user_id,
    p.full_name,
    p.team_id,
    t.name as team_name,
    p.annual_leave_days as total_allowance,
    COALESCE(used_leave.total_used, 0) as used_days,
    COALESCE(pending_leave.total_pending, 0) as pending_days,
    (p.annual_leave_days - COALESCE(used_leave.total_used, 0) - COALESCE(pending_leave.total_pending, 0)) as remaining_days,
    EXTRACT(YEAR FROM CURRENT_DATE) as calculation_year
FROM profiles p
JOIN teams t ON t.id = p.team_id
LEFT JOIN (
    SELECT 
        user_id,
        SUM(working_days) as total_used
    FROM leave_requests 
    WHERE status = 'approved'
    AND start_date >= (EXTRACT(YEAR FROM CURRENT_DATE) || '-01-01')::DATE
    AND start_date <= (EXTRACT(YEAR FROM CURRENT_DATE) || '-12-31')::DATE
    GROUP BY user_id
) used_leave ON used_leave.user_id = p.id
LEFT JOIN (
    SELECT 
        user_id,
        SUM(working_days) as total_pending
    FROM leave_requests 
    WHERE status = 'pending'
    AND start_date >= CURRENT_DATE
    GROUP BY user_id
) pending_leave ON pending_leave.user_id = p.id
WHERE p.is_active = true;

-- Create indexes on leave balance view
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_leave_balance_user_id ON user_leave_balance(user_id);
CREATE INDEX IF NOT EXISTS idx_user_leave_balance_team ON user_leave_balance(team_id);
CREATE INDEX IF NOT EXISTS idx_user_leave_balance_remaining ON user_leave_balance(remaining_days);

-- =====================================================
-- FUNCTIONS FOR COMPLEX QUERIES
-- =====================================================

-- Function to get team workload for a specific period
CREATE OR REPLACE FUNCTION get_team_workload(
    p_team_id UUID,
    p_start_date DATE,
    p_end_date DATE
) RETURNS TABLE (
    date DATE,
    total_members BIGINT,
    members_on_leave BIGINT,
    members_working BIGINT,
    workload_percentage NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    WITH date_series AS (
        SELECT generate_series(p_start_date, p_end_date, '1 day'::interval)::DATE as date
    ),
    team_members AS (
        SELECT COUNT(*) as total
        FROM profiles p
        WHERE p.team_id = p_team_id
    )
    SELECT 
        ds.date,
        tm.total as total_members,
        COALESCE(ol.on_leave_count, 0) as members_on_leave,
        (tm.total - COALESCE(ol.on_leave_count, 0)) as members_working,
        CASE 
            WHEN tm.total > 0 THEN 
                ROUND(((tm.total - COALESCE(ol.on_leave_count, 0))::NUMERIC / tm.total::NUMERIC) * 100, 2)
            ELSE 0
        END as workload_percentage
    FROM date_series ds
    CROSS JOIN team_members tm
    LEFT JOIN (
        SELECT 
            lr.start_date,
            lr.end_date,
            COUNT(*) as on_leave_count
        FROM leave_requests lr
        JOIN profiles p ON p.id = lr.user_id
        WHERE p.team_id = p_team_id
        AND lr.status = 'approved'
        AND lr.start_date <= p_end_date
        AND lr.end_date >= p_start_date
        GROUP BY lr.start_date, lr.end_date
    ) ol ON ds.date >= ol.start_date AND ds.date <= ol.end_date
    ORDER BY ds.date;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to calculate attendance statistics
CREATE OR REPLACE FUNCTION get_attendance_stats(
    p_user_id UUID DEFAULT NULL,
    p_team_id UUID DEFAULT NULL,
    p_start_date DATE DEFAULT NULL,
    p_end_date DATE DEFAULT NULL
) RETURNS TABLE (
    user_id UUID,
    user_name TEXT,
    team_name TEXT,
    total_days BIGINT,
    present_days BIGINT,
    absent_days BIGINT,
    late_days BIGINT,
    leave_days BIGINT,
    attendance_rate NUMERIC,
    avg_hours_per_day NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        p.id as user_id,
        p.full_name as user_name,
        t.name as team_name,
        COUNT(a.id) as total_days,
        COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_days,
        COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as absent_days,
        COUNT(CASE WHEN a.status = 'late' THEN 1 END) as late_days,
        COUNT(CASE WHEN a.status = 'leave' THEN 1 END) as leave_days,
        CASE 
            WHEN COUNT(a.id) > 0 THEN 
                ROUND((COUNT(CASE WHEN a.status = 'present' THEN 1 END)::NUMERIC / COUNT(a.id)::NUMERIC) * 100, 2)
            ELSE 0
        END as attendance_rate,
        ROUND(
            AVG(
                CASE WHEN a.check_in IS NOT NULL AND a.check_out IS NOT NULL 
                THEN EXTRACT(EPOCH FROM (a.check_out - a.check_in))/3600 
                END
            ), 2
        ) as avg_hours_per_day
    FROM profiles p
    JOIN teams t ON t.id = p.team_id
    LEFT JOIN attendance a ON a.user_id = p.id
        AND (p_user_id IS NULL OR p.id = p_user_id)
    AND (p_team_id IS NULL OR p.team_id = p_team_id)
    AND (p_start_date IS NULL OR a.date >= p_start_date)
    AND (p_end_date IS NULL OR a.date <= p_end_date)
    GROUP BY p.id, p.full_name, t.name
    ORDER BY user_name;
END;
$$ LANGUAGE plpgsql STABLE;

-- =====================================================
-- REFRESH MATERIALIZED VIEWS AUTOMATICALLY
-- =====================================================

-- Function to refresh all materialized views
CREATE OR REPLACE FUNCTION refresh_materialized_views() RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW team_leave_summary;
    REFRESH MATERIALIZED VIEW monthly_attendance_summary;
    REFRESH MATERIALIZED VIEW user_leave_balance;
END;
$$ LANGUAGE plpgsql;

-- Schedule materialized view refresh (daily at 1 AM)
SELECT cron.schedule(
    'refresh-materialized-views',
    '0 1 * * *',
    'SELECT refresh_materialized_views();'
);

-- =====================================================
-- QUERY OPTIMIZATION SETTINGS
-- =====================================================

-- Ensure proper statistics are collected
ALTER SYSTEM SET default_statistics_target = 500;

-- =====================================================
-- PARTITIONING FOR LARGE TABLES (Future consideration)
-- =====================================================

-- Comment: For very large deployments, consider partitioning attendance and audit_logs tables by date
-- This would require more complex setup but can significantly improve performance for time-based queries

-- =====================================================
-- PERMISSIONS AND GRANTS
-- =====================================================

-- Grant access to materialized views
GRANT SELECT ON team_leave_summary TO authenticated;
GRANT SELECT ON monthly_attendance_summary TO authenticated;
GRANT SELECT ON user_leave_balance TO authenticated;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION get_team_workload TO authenticated;
GRANT EXECUTE ON FUNCTION get_attendance_stats TO authenticated;
GRANT EXECUTE ON FUNCTION refresh_materialized_views TO service_role;

-- =====================================================
-- PERFORMANCE MONITORING
-- =====================================================

-- View to monitor slow queries (requires pg_stat_statements extension)
CREATE OR REPLACE VIEW slow_queries AS
SELECT 
    query,
    calls,
    total_time,
    mean_time,
    rows,
    100.0 * shared_blks_hit / nullif(shared_blks_hit + shared_blks_read, 0) AS hit_percent
FROM pg_stat_statements
WHERE calls > 10
ORDER BY mean_time DESC
LIMIT 20;

-- Grant access to performance monitoring view (admin only)
-- Note: This view will only work if pg_stat_statements extension is enabled
REVOKE ALL ON slow_queries FROM PUBLIC;

COMMENT ON MATERIALIZED VIEW team_leave_summary IS 'Cached team leave statistics for dashboard performance';
COMMENT ON MATERIALIZED VIEW monthly_attendance_summary IS 'Pre-calculated monthly attendance statistics';
COMMENT ON MATERIALIZED VIEW user_leave_balance IS 'Current leave balance for all active users';
COMMENT ON FUNCTION get_team_workload IS 'Calculate team workload for a specific period';
COMMENT ON FUNCTION get_attendance_stats IS 'Get detailed attendance statistics with filters';
COMMENT ON FUNCTION refresh_materialized_views IS 'Refresh all materialized views';

-- Log the completion of performance optimizations
INSERT INTO email_logs (recipient, subject, template, success, sent_at, metadata) 
VALUES (
    'system@absensio.com', 
    'Performance Optimizations Applied', 
    'system_notification',
    true, 
    NOW(), 
    jsonb_build_object(
        'migration', '006_performance_optimizations',
        'indexes_created', 25,
        'materialized_views', 3,
        'functions_created', 3
    )
);