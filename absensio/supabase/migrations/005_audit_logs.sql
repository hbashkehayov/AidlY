-- Create audit_logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    session_id TEXT,
    request_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add indexes for better performance
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_session ON audit_logs(session_id) WHERE session_id IS NOT NULL;

-- Enable RLS
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Only admins and accountants can view audit logs
CREATE POLICY "Only admins and accountants can view audit logs"
    ON audit_logs
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND role IN ('admin', 'accountant')
        )
    );

-- Only system can insert audit logs (via service role)
CREATE POLICY "Only system can insert audit logs"
    ON audit_logs
    FOR INSERT
    TO service_role
    WITH CHECK (true);

-- Create function to log audit events
CREATE OR REPLACE FUNCTION log_audit_event(
    p_user_id UUID,
    p_action TEXT,
    p_entity_type TEXT,
    p_entity_id UUID,
    p_old_values JSONB DEFAULT NULL,
    p_new_values JSONB DEFAULT NULL,
    p_ip_address TEXT DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL,
    p_session_id TEXT DEFAULT NULL,
    p_request_id TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
    audit_id UUID;
BEGIN
    INSERT INTO audit_logs (
        user_id,
        action,
        entity_type,
        entity_id,
        old_values,
        new_values,
        ip_address,
        user_agent,
        session_id,
        request_id
    ) VALUES (
        p_user_id,
        p_action,
        p_entity_type,
        p_entity_id,
        p_old_values,
        p_new_values,
        CAST(p_ip_address AS INET),
        p_user_agent,
        p_session_id,
        p_request_id
    ) RETURNING id INTO audit_id;
    
    RETURN audit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create triggers for automatic audit logging
CREATE OR REPLACE FUNCTION audit_trigger_function() RETURNS TRIGGER AS $$
DECLARE
    old_data JSONB;
    new_data JSONB;
    user_id UUID;
    action_type TEXT;
BEGIN
    -- Get current user
    user_id := auth.uid();
    
    -- Determine action type
    IF TG_OP = 'INSERT' THEN
        action_type := 'CREATE';
        new_data := to_jsonb(NEW);
        old_data := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
        action_type := 'UPDATE';
        old_data := to_jsonb(OLD);
        new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'DELETE' THEN
        action_type := 'DELETE';
        old_data := to_jsonb(OLD);
        new_data := NULL;
    END IF;
    
    -- Log the audit event
    PERFORM log_audit_event(
        user_id,
        action_type,
        TG_TABLE_NAME::TEXT,
        COALESCE(NEW.id, OLD.id),
        old_data,
        new_data
    );
    
    -- Return appropriate record
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add audit triggers to important tables
CREATE TRIGGER audit_leave_requests_trigger
    AFTER INSERT OR UPDATE OR DELETE ON leave_requests
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

CREATE TRIGGER audit_profiles_trigger
    AFTER INSERT OR UPDATE OR DELETE ON profiles
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

CREATE TRIGGER audit_teams_trigger
    AFTER INSERT OR UPDATE OR DELETE ON teams
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

CREATE TRIGGER audit_sick_notes_trigger
    AFTER INSERT OR UPDATE OR DELETE ON sick_notes
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

CREATE TRIGGER audit_attendance_trigger
    AFTER INSERT OR UPDATE OR DELETE ON attendance
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

-- Create view for audit log analysis
CREATE OR REPLACE VIEW audit_summary AS
SELECT 
    al.action,
    al.entity_type,
    COUNT(*) as event_count,
    COUNT(DISTINCT al.user_id) as unique_users,
    MIN(al.created_at) as first_event,
    MAX(al.created_at) as last_event,
    p.full_name as most_active_user
FROM audit_logs al
LEFT JOIN profiles p ON p.id = (
    SELECT user_id 
    FROM audit_logs al2 
    WHERE al2.action = al.action 
    AND al2.entity_type = al.entity_type 
    GROUP BY user_id 
    ORDER BY COUNT(*) DESC 
    LIMIT 1
)
WHERE al.created_at >= NOW() - INTERVAL '30 days'
GROUP BY al.action, al.entity_type, p.full_name
ORDER BY event_count DESC;

-- Create function to get user activity summary
CREATE OR REPLACE FUNCTION get_user_activity_summary(
    p_user_id UUID,
    p_days INTEGER DEFAULT 30
) RETURNS TABLE (
    action TEXT,
    entity_type TEXT,
    count BIGINT,
    last_activity TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        al.action,
        al.entity_type,
        COUNT(*)::BIGINT,
        MAX(al.created_at)
    FROM audit_logs al
    WHERE al.user_id = p_user_id
    AND al.created_at >= NOW() - (p_days || ' days')::INTERVAL
    GROUP BY al.action, al.entity_type
    ORDER BY COUNT(*) DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to detect suspicious activity
CREATE OR REPLACE FUNCTION detect_suspicious_activity(
    p_hours INTEGER DEFAULT 1
) RETURNS TABLE (
    user_id UUID,
    user_name TEXT,
    action_count BIGINT,
    distinct_entities BIGINT,
    recent_activity JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        al.user_id,
        p.full_name as user_name,
        COUNT(*)::BIGINT as action_count,
        COUNT(DISTINCT al.entity_type || '-' || al.entity_id::TEXT)::BIGINT as distinct_entities,
        jsonb_agg(
            jsonb_build_object(
                'action', al.action,
                'entity_type', al.entity_type,
                'created_at', al.created_at
            ) ORDER BY al.created_at DESC
        ) as recent_activity
    FROM audit_logs al
    JOIN profiles p ON p.id = al.user_id
    WHERE al.created_at >= NOW() - (p_hours || ' hours')::INTERVAL
    AND al.user_id IS NOT NULL
    GROUP BY al.user_id, p.full_name
    HAVING COUNT(*) > 50 -- More than 50 actions per hour is suspicious
    ORDER BY action_count DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to cleanup old audit logs (keep for 2 years by default)
CREATE OR REPLACE FUNCTION cleanup_old_audit_logs(
    p_retention_days INTEGER DEFAULT 730
) RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM audit_logs 
    WHERE created_at < NOW() - (p_retention_days || ' days')::INTERVAL;
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    -- Log the cleanup operation
    PERFORM log_audit_event(
        NULL,
        'CLEANUP',
        'audit_logs',
        NULL,
        NULL,
        jsonb_build_object(
            'deleted_count', deleted_count,
            'retention_days', p_retention_days
        )
    );
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION log_audit_event TO service_role;
GRANT EXECUTE ON FUNCTION get_user_activity_summary TO authenticated;
GRANT EXECUTE ON FUNCTION detect_suspicious_activity TO authenticated;
GRANT EXECUTE ON FUNCTION cleanup_old_audit_logs TO service_role;

-- Schedule automatic cleanup (runs monthly)
SELECT cron.schedule(
    'cleanup-audit-logs',
    '0 2 1 * *', -- Run at 2 AM on the 1st of each month
    $$SELECT cleanup_old_audit_logs(730);$$
);

COMMENT ON TABLE audit_logs IS 'Comprehensive audit trail for all system activities';
COMMENT ON FUNCTION log_audit_event IS 'Function to manually log audit events';
COMMENT ON FUNCTION audit_trigger_function IS 'Trigger function for automatic audit logging';
COMMENT ON VIEW audit_summary IS 'Summary view of audit activities for the last 30 days';
COMMENT ON FUNCTION get_user_activity_summary IS 'Get activity summary for a specific user';
COMMENT ON FUNCTION detect_suspicious_activity IS 'Detect potentially suspicious user activity';
COMMENT ON FUNCTION cleanup_old_audit_logs IS 'Remove audit logs older than specified retention period';