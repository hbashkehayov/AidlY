# 📧 Email Integration Complete Guide - Absensio

## 🚀 Overview

All email templates have been successfully integrated into the Absensio Leave Management System. This guide covers setup, deployment, and testing of all email functionalities.

## 📋 Implemented Email Templates

### 1. **User Authentication Emails**
- ✅ **Welcome Email** - Sent after user registration
- ✅ **Password Reset** - Password recovery flow

### 2. **Leave Management Emails**
- ✅ **Leave Request Submitted** - Notifies team leaders and admins
- ✅ **Leave Approved** - Confirms approval to employee
- ✅ **Leave Rejected** - Informs employee with reason

### 3. **Sick Note Management**
- ✅ **Sick Note Uploaded** - Notifies accountants

### 4. **Scheduled Reminders**
- ✅ **Daily Absence Report** - Daily at 8:00 AM
- ✅ **Upcoming Leave Reminder** - Daily at 9:00 AM (3 days notice)
- ✅ **Leave Ending Reminder** - Daily at 5:00 PM (return tomorrow)
- ✅ **Leave Expiring Reminder** - Mondays in December at 10:00 AM
- ✅ **Monthly Report** - 1st of month at 9:00 AM
- ✅ **Attendance Reminder** - Weekdays at 9:00 AM

## 🔧 Setup Instructions

### 1. Environment Variables

Add these to your `.env.local` file:

```env
# Resend API Configuration
RESEND_API_KEY=your_resend_api_key_here
RESEND_FROM_EMAIL=noreply@yourdomain.com

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

### 2. Database Setup

Run the migration to set up email infrastructure:

```bash
# Apply email logs table and cron jobs
supabase db push --db-url "postgresql://postgres:password@localhost:5432/postgres"

# Or using the migration file
psql -U postgres -d your_database -f supabase/migrations/016_email_cron_jobs.sql
```

### 3. Deploy Supabase Edge Functions

```bash
# Deploy all email functions
supabase functions deploy daily-absence-report
supabase functions deploy upcoming-leave-reminder
supabase functions deploy leave-ending-reminder
supabase functions deploy leave-expiring-reminder
supabase functions deploy monthly-report
supabase functions deploy attendance-reminder
supabase functions deploy send-email
```

### 4. Configure Supabase Cron Jobs

The cron jobs are automatically created by the migration. To verify:

```sql
-- Check scheduled jobs
SELECT * FROM cron.job WHERE jobname LIKE '%reminder%' OR jobname LIKE '%report%';

-- View the custom view
SELECT * FROM scheduled_email_jobs;
```

## 🧪 Testing Email Templates

### Via Admin Interface

1. Navigate to `/admin/email-test` as an admin user
2. Select any template from the dropdown
3. Optionally specify a recipient email
4. Click "Send Test Email"

### Via API

```bash
# List all available templates
curl -X GET http://localhost:3000/api/test-email \
  -H "Authorization: Bearer YOUR_TOKEN"

# Send a test email
curl -X POST http://localhost:3000/api/test-email \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "template": "leaveApproved",
    "recipientEmail": "test@example.com"
  }'
```

### Manually Trigger Scheduled Jobs

```bash
# Trigger a scheduled job manually
curl -X POST http://localhost:3000/api/trigger-scheduled-email \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "jobName": "daily-absence-report"
  }'
```

## 📊 Email Logs

Monitor sent emails in the database:

```sql
-- View recent email logs
SELECT * FROM email_logs 
ORDER BY created_at DESC 
LIMIT 50;

-- Check email statistics
SELECT 
  template,
  status,
  COUNT(*) as count
FROM email_logs
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY template, status;
```

## 🔄 Email Flow Diagrams

### Leave Request Flow
```
Employee submits leave request
    ↓
System sends "leaveRequestSubmitted" to:
    - Team Leader
    - All Admins
    ↓
Team Leader/Admin approves or rejects
    ↓
System sends:
    - "leaveApproved" OR
    - "leaveRejected" (with reason)
    to Employee
```

### Scheduled Reminders Flow
```
Daily Jobs:
- 8:00 AM → Daily Absence Report → Managers
- 9:00 AM → Upcoming Leave (3 days) → Team Leaders
- 9:00 AM → Attendance Reminder → Active Employees
- 5:00 PM → Return Tomorrow → Employees on leave

Monthly Jobs:
- 1st day → Monthly Report → All Employees
- December Mondays → Leave Expiry Warning → Employees with unused days
```

## 🛠️ Troubleshooting

### Email Not Sending

1. **Check Resend API Key**
   ```bash
   echo $RESEND_API_KEY
   ```

2. **Verify Edge Function Logs**
   ```bash
   supabase functions logs send-email
   ```

3. **Check Email Logs Table**
   ```sql
   SELECT * FROM email_logs 
   WHERE status = 'error' 
   ORDER BY created_at DESC;
   ```

### Cron Jobs Not Running

1. **Verify pg_cron is installed**
   ```sql
   SELECT * FROM pg_extension WHERE extname = 'pg_cron';
   ```

2. **Check cron job status**
   ```sql
   SELECT * FROM cron.job;
   ```

3. **Manually trigger function**
   ```sql
   SELECT trigger_email_function('daily-absence-report');
   ```

## 📈 Performance Optimization

### Email Queue Management

For high-volume scenarios, consider:

1. **Batch Processing**
   - Group similar emails
   - Use Resend's batch API

2. **Rate Limiting**
   - Implement delays between bulk sends
   - Monitor Resend API limits

3. **Async Processing**
   - Use background jobs for non-critical emails
   - Implement retry logic

## 🔐 Security Considerations

1. **API Keys**
   - Never commit API keys to version control
   - Use environment variables
   - Rotate keys regularly

2. **Email Validation**
   - Validate email addresses before sending
   - Implement rate limiting per user
   - Log all email activities

3. **Template Injection**
   - Sanitize all dynamic content
   - Use parameterized templates
   - Avoid executing user-provided code

## 📝 Adding New Email Templates

To add a new email template:

1. **Update `/src/lib/email/resend.ts`**
   ```typescript
   export const emailTemplates = {
     // ... existing templates
     newTemplate: (data: NewTemplateData) => ({
       subject: 'Your Subject',
       html: `<div>Your HTML content</div>`,
       text: 'Plain text version'
     })
   }
   ```

2. **Update Edge Function if needed**
3. **Add to test interface**
4. **Document the new template**

## 🎯 Next Steps

1. **Monitor Usage**
   - Set up dashboards for email metrics
   - Track delivery rates
   - Monitor bounce rates

2. **Optimize Templates**
   - A/B test subject lines
   - Improve email design
   - Add personalization

3. **Enhance Features**
   - Add email preferences per user
   - Implement digest emails
   - Add calendar invites to leave approvals

## 📞 Support

For issues or questions:
- Check the email logs table
- Review Edge Function logs
- Contact system administrator

---

**Last Updated**: December 2024
**Version**: 1.0.0
**Status**: ✅ All email templates integrated and tested