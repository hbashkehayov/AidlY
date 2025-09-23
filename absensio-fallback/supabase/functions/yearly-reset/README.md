# Yearly Leave Balance Reset Function

This Edge Function automatically resets employee leave balances at the start of each year.

## Setup Instructions

### 1. Deploy the Edge Function

```bash
supabase functions deploy yearly-reset
```

### 2. Set up Cron Job (Choose one option)

#### Option A: Daily Check (Recommended)
Run every day at midnight to catch the new year immediately:

```sql
-- In Supabase SQL Editor
SELECT cron.schedule(
  'yearly-leave-reset-daily',
  '0 0 * * *', -- Runs at midnight every day
  $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/yearly-reset',
    headers := jsonb_build_object(
      'Authorization', 'Bearer YOUR_ANON_KEY',
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
```

#### Option B: Annual Check
Run only on January 1st at midnight:

```sql
-- In Supabase SQL Editor
SELECT cron.schedule(
  'yearly-leave-reset-annual',
  '0 0 1 1 *', -- Runs at midnight on January 1st
  $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/yearly-reset',
    headers := jsonb_build_object(
      'Authorization', 'Bearer YOUR_ANON_KEY',
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  ) AS request_id;
  $$
);
```

### 3. Manual Testing

Test the function manually:

```bash
curl -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/yearly-reset \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'
```

## How It Works

The yearly reset system works at three levels:

### 1. Database Trigger (Automatic)
- When any profile is updated, the `auto_reset_if_needed()` trigger checks if a reset is needed
- If the user's `current_year` is less than the actual current year, it automatically:
  - Archives the previous year's balance to `leave_balance_history`
  - Resets `used_leave_days` to 0
  - Updates `current_year` to the current year
  - Calculates and applies carry-forward days (max 5 days)

### 2. Middleware Check (On Every Request)
- The Next.js middleware triggers a profile update on dashboard access
- This ensures users get reset immediately when accessing the app in a new year

### 3. Scheduled Edge Function (Backup)
- Runs daily/annually to catch any users who haven't logged in
- Ensures all users are reset even if they don't access the system

## Monitoring

View reset history:

```sql
-- Check reset history
SELECT * FROM leave_balance_history
ORDER BY reset_date DESC;

-- Check users needing reset
SELECT id, full_name, current_year
FROM profiles
WHERE current_year < EXTRACT(YEAR FROM CURRENT_DATE);
```

## Troubleshooting

If resets aren't happening automatically:

1. **Check the trigger exists:**
```sql
SELECT * FROM pg_trigger WHERE tgname = 'trigger_auto_reset_on_update';
```

2. **Manually trigger reset for all users:**
```sql
SELECT scheduled_yearly_reset();
```

3. **Reset a specific user:**
```sql
SELECT reset_yearly_leave_balance('user-uuid-here', 5, null);
```

## Notes

- The system automatically carries forward up to 5 unused days
- All resets are logged in `leave_balance_history` for audit purposes
- The `used_leave_days` field in profiles is reset to 0, but actual usage is always calculated from leave_requests table