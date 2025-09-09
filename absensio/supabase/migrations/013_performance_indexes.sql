-- Performance optimization indexes
-- Add composite indexes for common query patterns

-- Drop existing single-column indexes that will be replaced by composite ones
DROP INDEX IF EXISTS idx_attendance_user_id;
DROP INDEX IF EXISTS idx_attendance_date;
DROP INDEX IF EXISTS idx_leave_requests_user_id;
DROP INDEX IF EXISTS idx_leave_requests_status;
DROP INDEX IF EXISTS idx_sick_notes_user_id;

-- Composite indexes for leave_requests (most queried table)
CREATE INDEX IF NOT EXISTS idx_leave_requests_status_date 
    ON leave_requests(status, start_date, end_date) 
    WHERE status IN ('pending', 'approved');

CREATE INDEX IF NOT EXISTS idx_leave_requests_user_status_date 
    ON leave_requests(user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leave_requests_team_pending
    ON leave_requests(status, created_at DESC) 
    WHERE status = 'pending';

-- Composite index for calendar queries (approved leaves in date range)
CREATE INDEX IF NOT EXISTS idx_leave_requests_calendar
    ON leave_requests(status, start_date, end_date, user_id, type)
    WHERE status = 'approved';

-- Composite indexes for attendance
CREATE INDEX IF NOT EXISTS idx_attendance_user_date_status
    ON attendance(user_id, date DESC, status);

CREATE INDEX IF NOT EXISTS idx_attendance_date_status
    ON attendance(date, status)
    WHERE status != 'absent';

-- Composite indexes for profiles with teams
CREATE INDEX IF NOT EXISTS idx_profiles_team_role
    ON profiles(team_id, role)
    WHERE team_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_role_active
    ON profiles(role, created_at)
    WHERE role IN ('admin', 'team_leader', 'accountant');

-- Composite indexes for sick_notes
CREATE INDEX IF NOT EXISTS idx_sick_notes_user_date
    ON sick_notes(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sick_notes_date_range
    ON sick_notes(start_date, end_date, created_at DESC);

-- Email logs optimization
CREATE INDEX IF NOT EXISTS idx_email_logs_status_created
    ON email_logs(status, created_at DESC);

-- Partial indexes for common filters
CREATE INDEX IF NOT EXISTS idx_leave_requests_pending_by_team
    ON leave_requests(user_id, created_at DESC)
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_leave_requests_recent_approved
    ON leave_requests(user_id, approved_at DESC)
    WHERE status = 'approved' AND approved_at IS NOT NULL;

-- Covering indexes for dashboard queries
CREATE INDEX IF NOT EXISTS idx_profiles_dashboard_data
    ON profiles(id, email, full_name, role, team_id, annual_leave_days, used_leave_days);

-- Statistics update for query planner
ANALYZE leave_requests;
ANALYZE profiles;
ANALYZE attendance;
ANALYZE sick_notes;
ANALYZE email_logs;