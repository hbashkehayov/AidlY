# Leave Calculation Issue - Analysis and Fix

## Problem Summary
The dashboard doesn't display the correct remaining paid leave days. Users are having more days deducted than they actually took (e.g., 11 days deducted for only 3 days of paid leave).

## Root Cause Analysis

### 1. **Duplicate Calculation Issue**
The system has been calculating leave days TWICE:

1. **Database Trigger** (from migration 002): 
   - Automatically runs when leave status changes to 'approved'
   - Uses CALENDAR days calculation: `end_date - start_date + 1`
   - Doesn't account for weekends or holidays
   - INCORRECT calculation method

2. **API Layer** (in `/api/leave-requests/[id]/approve/route.ts`):
   - Also updates `used_leave_days` when approving
   - Uses WORKING days calculation via `calculateWorkingDays()`
   - Excludes weekends and Bulgarian holidays
   - CORRECT calculation method

### 2. **Why the Numbers Don't Add Up**

Example scenario:
- Employee requests leave from Monday to Friday (5 calendar days)
- Working days = 5 days (if no holidays)
- What happens:
  1. Database trigger adds: 5 days (calendar calculation)
  2. API also adds: 5 days (working days calculation)
  3. Total deducted: 10 days instead of 5!

### 3. **Additional Issues Found**

- **Unpaid and Sick Leave**: These should NOT affect the leave balance at all, but the old trigger was counting ALL leave types
- **No distinction**: The dashboard shows `used_leave_days` which includes everything, not just paid leave

## The Solution

### Immediate Fix (Database Level)

1. **Remove the problematic trigger** that's causing double calculation
2. **Recalculate all balances** based on actual approved paid leave requests
3. **Ensure only API handles calculations** going forward

### Run These Steps:

1. **Apply the migration fix:**
```bash
cd /root/absensio
# Connect to your Supabase database and run:
psql $DATABASE_URL < supabase/migrations/009_fix_leave_calculation_duplicates.sql
```

2. **Check what will be fixed:**
```sql
-- See the current vs correct calculations
SELECT * FROM fix_leave_balances();
```

3. **Apply the fixes:**
```sql
-- This will correct all user balances
SELECT apply_leave_balance_fixes();
```

### Code-Level Improvements Needed

1. **Dashboard Display** (`/src/app/(dashboard)/dashboard/page.tsx`):
   - Currently shows total `used_leave_days` for all leave types
   - Should only count PAID leave for the balance calculation

2. **API Consistency**:
   - Ensure all endpoints use the same `calculateWorkingDays()` function
   - Never mix calendar and working day calculations

## Verification Steps

After applying the fix:

1. Check a user's current balance:
```sql
SELECT 
    full_name,
    annual_leave_days,
    used_leave_days,
    (annual_leave_days - used_leave_days) as remaining_days
FROM profiles 
WHERE email = 'user@example.com';
```

2. Verify their approved paid leaves:
```sql
SELECT 
    start_date,
    end_date,
    type,
    status,
    (end_date - start_date + 1) as calendar_days
FROM leave_requests
WHERE user_id = (SELECT id FROM profiles WHERE email = 'user@example.com')
AND status = 'approved'
AND type = 'paid';
```

## Prevention

1. **Never use database triggers for business logic** that involves complex calculations
2. **Single source of truth**: Calculations should happen in one place only (API layer)
3. **Clear separation**: 
   - Paid leave affects balance
   - Unpaid/sick leave doesn't affect balance
   - Display should make this clear

## Dashboard Fix

The dashboard should be updated to clearly show:
- **Annual Leave Allowance**: 20 days (or configured amount)
- **Used Paid Leave**: X days (only paid, approved leaves)
- **Remaining Paid Leave**: Annual - Used
- **Other Leave Taken**: Y days (unpaid + sick, for information only)

This ensures employees always know their exact paid leave balance.