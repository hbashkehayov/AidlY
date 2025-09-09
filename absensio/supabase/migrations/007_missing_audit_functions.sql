-- Missing Audit Functions for Absensio
-- This migration adds any missing database functions referenced by the audit system

-- Function: log_audit_event (referenced in auditLogger.logEvent)
CREATE OR REPLACE FUNCTION log_audit_event(
    p_action TEXT,
    p_entity_type TEXT,
    p_user_id UUID DEFAULT NULL,
    p_entity_id UUID DEFAULT NULL,
    p_old_values TEXT DEFAULT NULL,
    p_new_values TEXT DEFAULT NULL,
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
        request_id,
        created_at
    ) VALUES (
        p_user_id,
        p_action,
        p_entity_type,
        p_entity_id,
        CASE WHEN p_old_values IS NOT NULL THEN p_old_values::JSONB ELSE NULL END,
        CASE WHEN p_new_values IS NOT NULL THEN p_new_values::JSONB ELSE NULL END,
        p_ip_address,
        p_user_agent,
        p_session_id,
        p_request_id,
        NOW()
    ) RETURNING id INTO audit_id;

    RETURN audit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: get_user_activity_summary (referenced in auditLogger.getUserActivity)
CREATE OR REPLACE FUNCTION get_user_activity_summary(
    p_user_id UUID,
    p_days INTEGER DEFAULT 30
) RETURNS TABLE (
    action TEXT,
    entity_type TEXT,
    count BIGINT,
    recent_activity JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        al.action,
        al.entity_type,
        COUNT(*)::BIGINT as count,
        jsonb_agg(
            jsonb_build_object(
                'id', al.id,
                'entity_id', al.entity_id,
                'created_at', al.created_at,
                'ip_address', al.ip_address
            ) ORDER BY al.created_at DESC
        ) as recent_activity
    FROM audit_logs al
    WHERE al.user_id = p_user_id
    AND al.created_at >= NOW() - (p_days || ' days')::INTERVAL
    GROUP BY al.action, al.entity_type
    ORDER BY count DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: detect_suspicious_activity (referenced in auditLogger.getSuspiciousActivity)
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
        COUNT(DISTINCT al.entity_type || '-' || COALESCE(al.entity_id::TEXT, ''))::BIGINT as distinct_entities,
        jsonb_agg(
            jsonb_build_object(
                'action', al.action,
                'entity_type', al.entity_type,
                'created_at', al.created_at,
                'ip_address', al.ip_address
            ) ORDER BY al.created_at DESC
        ) as recent_activity
    FROM audit_logs al
    JOIN profiles p ON p.id = al.user_id
    WHERE al.created_at >= NOW() - (p_hours || ' hours')::INTERVAL
    AND al.user_id IS NOT NULL
    GROUP BY al.user_id, p.full_name
    HAVING COUNT(*) > 100 -- More than 100 actions per hour is suspicious
    ORDER BY action_count DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create the audit_summary view if it doesn't exist
CREATE OR REPLACE VIEW audit_summary AS
SELECT 
    al.action,
    al.entity_type,
    COUNT(*) as event_count,
    COUNT(DISTINCT al.user_id) as unique_users,
    MIN(al.created_at) as first_event,
    MAX(al.created_at) as last_event,
    most_active.full_name as most_active_user
FROM audit_logs al
LEFT JOIN LATERAL (
    SELECT p.full_name 
    FROM audit_logs al2 
    JOIN profiles p ON p.id = al2.user_id
    WHERE al2.action = al.action 
    AND al2.entity_type = al.entity_type 
    AND al2.created_at >= NOW() - INTERVAL '30 days'
    GROUP BY al2.user_id, p.full_name 
    ORDER BY COUNT(*) DESC 
    LIMIT 1
) most_active ON true
WHERE al.created_at >= NOW() - INTERVAL '30 days'
GROUP BY al.action, al.entity_type, most_active.full_name
ORDER BY event_count DESC;

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION log_audit_event TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_activity_summary TO authenticated;
GRANT EXECUTE ON FUNCTION detect_suspicious_activity TO authenticated;
GRANT SELECT ON audit_summary TO authenticated;

-- Add comment
COMMENT ON FUNCTION log_audit_event IS 'Creates audit log entries for system events';
COMMENT ON FUNCTION get_user_activity_summary IS 'Returns user activity summary for a given period';
COMMENT ON FUNCTION detect_suspicious_activity IS 'Detects potentially suspicious user activity patterns';
COMMENT ON VIEW audit_summary IS 'Provides summary statistics for audit events';