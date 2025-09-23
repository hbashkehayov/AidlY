# 🚀 Migration Instructions for Automated Notifications

## Overview
Two new migration files have been created but NOT yet applied to your Supabase database:
- `002_notification_triggers.sql` - Database triggers and views for notifications
- `003_cron_jobs.sql` - Scheduled jobs for automated reminders

## ⚠️ Prerequisites

1. **Enable Required Extensions in Supabase Dashboard:**
   - Go to your Supabase Dashboard
   - Navigate to Database → Extensions
   - Enable these extensions:
     - ✅ `uuid-ossp` (should already be enabled)
     - ✅ `pg_cron` (REQUIRED for scheduled jobs)
     - ✅ `pg_net` (REQUIRED for HTTP requests from database)

2. **Configure Edge Function Secrets:**
   ```bash
   # Set your Resend API key
   supabase secrets set RESEND_API_KEY=your_resend_api_key_here
   supabase secrets set RESEND_FROM_EMAIL=noreply@yourdomain.com
   ```

## 📋 What These Migrations Add

### Migration 002: Notification Triggers
- ✅ Automatic email logging when sick notes are uploaded
- ✅ Automatic leave balance updates on approval
- ✅ Team leave limit validation before approval
- ✅ Database views for monitoring:
  - `currently_absent` - Shows who's absent today
  - `upcoming_leaves` - Shows leaves in next 7 days
- ✅ Helper function `get_user_leave_stats()` for user statistics

### Migration 003: Cron Jobs
- ✅ Daily leave reminders (9:00 AM)
- ✅ Email queue processing (every 5 minutes)
- ✅ Annual leave reset (January 1st)
- ✅ Monthly summary reports (1st of each month)
- ✅ Old log cleanup (daily at 2:00 AM)

## 🔧 How to Apply Migrations

### Option 1: Using Supabase CLI (Recommended)

```bash
# 1. Navigate to project directory
cd /root/absensio

# 2. Link to your Supabase project
supabase link --project-ref your-project-id

# 3. Push migrations
supabase db push

# 4. Deploy Edge Functions
supabase functions deploy send-email
supabase functions deploy leave-reminders
```

### Option 2: Manual Application via Supabase Dashboard

1. Go to Supabase Dashboard → SQL Editor
2. Copy and paste `002_notification_triggers.sql`
3. Run the SQL
4. Copy and paste `003_cron_jobs.sql`
5. Run the SQL

### Option 3: Using the Migration Script

```bash
# Run the automated migration script
./apply-migrations.sh
```

## 🔍 Verification Steps

After applying migrations, verify they worked:

1. **Check Database Objects:**
   - Tables should have new triggers
   - Views `currently_absent` and `upcoming_leaves` should exist
   - Function `get_user_leave_stats()` should be available

2. **Check Cron Jobs:**
   ```sql
   -- Run in SQL Editor to see scheduled jobs
   SELECT * FROM cron.job;
   ```

3. **Test Email Notifications:**
   - Create a test leave request
   - Upload a test sick note
   - Check `email_logs` table for entries

## ⚠️ Important Notes

### About pg_cron
- Cron jobs require `pg_cron` extension to be enabled
- Some Supabase plans may have limitations on cron jobs
- Free tier typically allows basic cron functionality

### About Edge Functions
- Edge Functions need environment secrets configured
- Make sure `RESEND_API_KEY` is set in Supabase secrets
- Functions must be deployed separately from migrations

### Email Configuration
- Update `RESEND_FROM_EMAIL` to your verified domain
- Ensure Resend API key has proper permissions
- Test email sending before going to production

## 🐛 Troubleshooting

### If cron jobs don't run:
1. Verify `pg_cron` extension is enabled
2. Check cron job status:
   ```sql
   SELECT * FROM cron.job WHERE jobname LIKE 'daily-%';
   ```
3. Check Supabase logs for errors

### If emails don't send:
1. Verify Resend API key is set correctly
2. Check Edge Function logs in Supabase dashboard
3. Verify email templates are working:
   ```sql
   SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 10;
   ```

### If triggers don't fire:
1. Verify migrations were applied successfully
2. Check trigger status:
   ```sql
   SELECT * FROM pg_trigger WHERE tgname LIKE '%leave%';
   ```

## 📞 Manual Testing

To manually test the notification system:

```sql
-- Trigger leave reminders manually
SELECT trigger_leave_reminders();

-- Check currently absent employees
SELECT * FROM currently_absent;

-- Check upcoming leaves
SELECT * FROM upcoming_leaves;

-- Get stats for a specific user
SELECT * FROM get_user_leave_stats('user-uuid-here');
```

## ✅ Success Indicators

You'll know everything is working when:
1. Email notifications are sent automatically on leave requests
2. Daily absence reports are generated at 9 AM
3. Leave expiry reminders are sent at 60, 30, and 14 days before year-end
4. Team leaders get notified 3 days before team member leaves
5. Accountants get notified when sick notes are uploaded

## 🚨 Rollback Instructions

If you need to rollback these migrations:

```sql
-- Remove cron jobs
SELECT cron.unschedule('daily-leave-reminders');
SELECT cron.unschedule('process-email-queue');
SELECT cron.unschedule('annual-leave-reset');
SELECT cron.unschedule('monthly-summary-reports');
SELECT cron.unschedule('cleanup-old-logs');

-- Drop views
DROP VIEW IF EXISTS currently_absent;
DROP VIEW IF EXISTS upcoming_leaves;
DROP VIEW IF EXISTS cron_job_status;

-- Drop functions
DROP FUNCTION IF EXISTS notify_sick_note_upload() CASCADE;
DROP FUNCTION IF EXISTS update_leave_balance_on_approval() CASCADE;
DROP FUNCTION IF EXISTS validate_team_leave_limit() CASCADE;
DROP FUNCTION IF EXISTS get_user_leave_stats(UUID);
DROP FUNCTION IF EXISTS trigger_leave_reminders();

-- Remove triggers
DROP TRIGGER IF EXISTS on_sick_note_uploaded ON sick_notes;
DROP TRIGGER IF EXISTS on_leave_approved ON leave_requests;
DROP TRIGGER IF EXISTS validate_team_leave_before_approval ON leave_requests;
```