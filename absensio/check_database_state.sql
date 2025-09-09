-- Check what types already exist in the database
SELECT 
    n.nspname as schema,
    t.typname as type_name
FROM pg_type t
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
WHERE (t.typrelid = 0 OR (SELECT c.relkind = 'c' FROM pg_catalog.pg_class c WHERE c.oid = t.typrelid))
AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_type el WHERE el.oid = t.typelem AND el.typarray = t.oid)
AND n.nspname = 'public'
AND t.typname IN ('user_role', 'leave_type', 'request_status', 'attendance_status');

-- Check what tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_type = 'BASE TABLE'
ORDER BY table_name;

-- Check what triggers exist
SELECT trigger_name, event_object_table
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY trigger_name;

-- Check what functions exist related to our migrations
SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_type = 'FUNCTION'
AND routine_name IN (
    'notify_sick_note_upload',
    'update_leave_balance_on_approval',
    'validate_team_leave_limit',
    'check_team_leave_limit',
    'get_user_leave_stats',
    'trigger_leave_reminders'
);