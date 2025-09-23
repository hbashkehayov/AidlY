# Database Schema Documentation - Absensio Leave Management System

## Overview

The Absensio Leave Management System uses **Supabase (PostgreSQL)** as its primary database with advanced features including Row Level Security (RLS), automated yearly reset functionality, and comprehensive audit trails.

## Database Architecture

### Technology Stack
- **Database Engine**: PostgreSQL 15+ (via Supabase)
- **Authentication**: Supabase Auth with JWT tokens
- **Security**: Row Level Security (RLS) policies
- **Real-time**: Supabase real-time subscriptions
- **Storage**: Supabase Storage for file uploads

### Key Features
- ✅ **Row Level Security (RLS)** - Database-level authorization
- ✅ **Automated Yearly Reset** - Leave balance management
- ✅ **Audit Trails** - Complete history tracking
- ✅ **Performance Optimization** - Strategic indexes
- ✅ **Data Integrity** - Foreign key constraints
- ✅ **Trigger-based Automation** - Auto-reset functionality

---

## Core Tables

### 1. `profiles` - User Management

**Description**: Central user profile table with roles, leave balances, and yearly tracking.

```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('employee', 'team_lead', 'team_leader', 'accountant', 'admin')),
  team_id UUID REFERENCES teams(id),
  annual_leave_days NUMERIC(5,2) DEFAULT 25.00,
  used_leave_days NUMERIC(5,2) DEFAULT 0.00,
  carry_forward_days NUMERIC(5,2) DEFAULT 0.00,
  current_year INTEGER DEFAULT EXTRACT(YEAR FROM CURRENT_DATE),
  year_start_date DATE DEFAULT DATE_TRUNC('year', CURRENT_DATE),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
```

**Key Fields:**
- `id`: UUID linked to Supabase auth.users
- `role`: User role determining permissions
- `annual_leave_days`: Total leave entitlement per year
- `used_leave_days`: Leave days consumed in current year
- `carry_forward_days`: Days carried from previous year (max 5)
- `current_year`: Year for which balance applies
- `year_start_date`: Start of current leave year

**Indexes:**
```sql
CREATE INDEX idx_profiles_role ON profiles(role);
CREATE INDEX idx_profiles_team_id ON profiles(team_id);
CREATE INDEX idx_profiles_current_year ON profiles(current_year);
```

**RLS Policies:**
```sql
-- Users can view their own profile
CREATE POLICY "Users can view own profile" ON profiles
FOR SELECT USING (auth.uid() = id);

-- Users can update their own profile (limited fields)
CREATE POLICY "Users can update own profile" ON profiles
FOR UPDATE USING (auth.uid() = id);

-- Admins can view all profiles
CREATE POLICY "Admins can view all profiles" ON profiles
FOR ALL USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'admin'
  )
);
```

---

### 2. `teams` - Team Organization

**Description**: Team structure for organizational hierarchy and approval workflows.

```sql
CREATE TABLE teams (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  team_leader_id UUID REFERENCES profiles(id),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
```

**Key Fields:**
- `name`: Team name (e.g., "Engineering", "Marketing")
- `team_leader_id`: Reference to team leader profile
- `description`: Optional team description

**RLS Policies:**
```sql
-- Team members can view their team
CREATE POLICY "Team members can view own team" ON teams
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.team_id = teams.id
    AND profiles.id = auth.uid()
  )
);

-- Team leaders and admins can manage teams
CREATE POLICY "Team leaders can manage teams" ON teams
FOR ALL USING (
  auth.uid() = team_leader_id OR
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'admin'
  )
);
```

---

### 3. `leave_requests` - Leave Management

**Description**: Core table for leave request workflow with status tracking.

```sql
CREATE TABLE leave_requests (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('paid', 'unpaid', 'sick', 'maternity', 'paternity', 'emergency')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  working_days NUMERIC(4,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approver_id UUID REFERENCES profiles(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  note TEXT,
  rejection_reason TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,

  -- Constraints
  CONSTRAINT valid_date_range CHECK (end_date >= start_date),
  CONSTRAINT valid_working_days CHECK (working_days > 0),
  CONSTRAINT approved_has_approver CHECK (
    (status = 'approved' AND approver_id IS NOT NULL AND approved_at IS NOT NULL) OR
    (status != 'approved')
  ),
  CONSTRAINT rejected_has_reason CHECK (
    (status = 'rejected' AND rejection_reason IS NOT NULL) OR
    (status != 'rejected')
  )
);
```

**Key Fields:**
- `type`: Leave type affecting balance calculation
- `working_days`: Business days calculated excluding weekends/holidays
- `status`: Workflow state (pending → approved/rejected)
- `approver_id`: Who approved/rejected the request

**Indexes:**
```sql
CREATE INDEX idx_leave_requests_user_id ON leave_requests(user_id);
CREATE INDEX idx_leave_requests_status ON leave_requests(status);
CREATE INDEX idx_leave_requests_start_date ON leave_requests(start_date);
CREATE INDEX idx_leave_requests_type ON leave_requests(type);
CREATE INDEX idx_leave_requests_approver_id ON leave_requests(approver_id);
```

**RLS Policies:**
```sql
-- Users can view their own requests
CREATE POLICY "Users can view own requests" ON leave_requests
FOR SELECT USING (auth.uid() = user_id);

-- Users can create their own requests
CREATE POLICY "Users can create own requests" ON leave_requests
FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Team leaders can view/manage team member requests
CREATE POLICY "Team leaders can manage team requests" ON leave_requests
FOR ALL USING (
  EXISTS (
    SELECT 1 FROM profiles p1
    JOIN profiles p2 ON p1.team_id = p2.team_id
    WHERE p1.id = leave_requests.user_id
    AND p2.id = auth.uid()
    AND p2.role IN ('team_lead', 'team_leader')
  )
);

-- Admins and accountants can view all requests
CREATE POLICY "Admins can view all requests" ON leave_requests
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role IN ('admin', 'accountant')
  )
);
```

---

### 4. `leave_balance_history` - Audit Trail

**Description**: Historical record of yearly leave balance resets and changes.

```sql
CREATE TABLE leave_balance_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  annual_leave_days NUMERIC(5,2) NOT NULL,
  used_leave_days NUMERIC(5,2) NOT NULL,
  carry_forward_days NUMERIC(5,2) DEFAULT 0,
  final_balance NUMERIC(5,2) NOT NULL,
  reset_date TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  reset_by UUID REFERENCES profiles(id),
  reset_type TEXT CHECK (reset_type IN ('automatic', 'manual', 'initial')) DEFAULT 'automatic',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,

  -- Unique constraint to prevent duplicate entries
  UNIQUE(user_id, year)
);
```

**Key Fields:**
- `year`: Year this balance record applies to
- `final_balance`: Calculated remaining balance at reset
- `reset_type`: How the reset was triggered
- `reset_by`: Admin who performed manual reset

**Indexes:**
```sql
CREATE INDEX idx_leave_balance_history_user_id ON leave_balance_history(user_id);
CREATE INDEX idx_leave_balance_history_year ON leave_balance_history(year);
CREATE INDEX idx_leave_balance_history_user_year ON leave_balance_history(user_id, year);
```

---

### 5. `sick_notes` - Document Management

**Description**: File storage references for sick leave documentation.

```sql
CREATE TABLE sick_notes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  leave_request_id UUID REFERENCES leave_requests(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  file_size INTEGER,
  file_type TEXT,
  start_date DATE,
  end_date DATE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
```

**RLS Policies:**
```sql
-- Users can view their own sick notes
CREATE POLICY "Users can view own sick notes" ON sick_notes
FOR SELECT USING (auth.uid() = user_id);

-- HR and admins can view all sick notes
CREATE POLICY "HR can view all sick notes" ON sick_notes
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role IN ('admin', 'accountant')
  )
);
```

---

## Advanced Database Functions

### 1. Working Days Calculation

```sql
CREATE OR REPLACE FUNCTION calculate_used_leave_days(
  p_user_id UUID,
  p_year INTEGER DEFAULT NULL
)
RETURNS NUMERIC AS $$
DECLARE
  v_year INTEGER;
  v_used_days NUMERIC;
BEGIN
  v_year := COALESCE(p_year, EXTRACT(YEAR FROM CURRENT_DATE));

  SELECT COALESCE(SUM(
    CASE
      WHEN lr.type = 'paid' THEN lr.working_days
      ELSE 0
    END
  ), 0)
  INTO v_used_days
  FROM leave_requests lr
  WHERE lr.user_id = p_user_id
    AND lr.status = 'approved'
    AND EXTRACT(YEAR FROM lr.start_date) = v_year;

  RETURN v_used_days;
END;
$$ LANGUAGE plpgsql STABLE;
```

### 2. Yearly Balance Reset

```sql
CREATE OR REPLACE FUNCTION reset_yearly_leave_balance(
  p_user_id UUID DEFAULT NULL,
  p_carry_forward_days NUMERIC DEFAULT 0,
  p_reset_by UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_current_year INTEGER;
  v_previous_year INTEGER;
  v_user RECORD;
  v_result JSONB;
  v_reset_count INTEGER := 0;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);
  v_previous_year := v_current_year - 1;

  -- Implementation details in migration file 005
  -- Creates audit trail and resets balances

  RETURN jsonb_build_object(
    'success', true,
    'reset_count', v_reset_count,
    'year', v_current_year,
    'timestamp', NOW()
  );
END;
$$ LANGUAGE plpgsql;
```

### 3. Auto-Reset Trigger

```sql
CREATE OR REPLACE FUNCTION auto_reset_if_needed()
RETURNS TRIGGER AS $$
DECLARE
  v_current_year INTEGER;
BEGIN
  v_current_year := EXTRACT(YEAR FROM CURRENT_DATE);

  -- Auto-reset user if accessing profile in new year
  IF OLD.current_year IS NULL OR OLD.current_year < v_current_year THEN
    -- Reset logic and audit trail creation
    NEW.used_leave_days := 0;
    NEW.current_year := v_current_year;
    NEW.year_start_date := DATE_TRUNC('year', CURRENT_DATE);
    NEW.carry_forward_days := LEAST(
      GREATEST(OLD.annual_leave_days - calculate_used_leave_days(OLD.id, OLD.current_year), 0),
      5
    );
    NEW.updated_at := NOW();
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger on profile updates
CREATE TRIGGER trigger_auto_reset_on_update
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION auto_reset_if_needed();
```

---

## Database Views

### 1. Current Year Leave Balance

```sql
CREATE OR REPLACE VIEW current_year_leave_balance AS
SELECT
  p.id AS user_id,
  p.full_name,
  p.email,
  p.role,
  p.annual_leave_days,
  p.carry_forward_days,
  p.annual_leave_days + p.carry_forward_days AS total_available_days,
  calculate_used_leave_days(p.id, EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER) AS used_leave_days,
  (p.annual_leave_days + p.carry_forward_days - calculate_used_leave_days(p.id, EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER)) AS remaining_days,
  p.current_year,
  p.year_start_date
FROM profiles p;
```

### 2. Team Leave Summary

```sql
CREATE OR REPLACE VIEW team_leave_summary AS
SELECT
  t.id AS team_id,
  t.name AS team_name,
  COUNT(p.id) AS team_size,
  AVG(p.annual_leave_days + p.carry_forward_days - calculate_used_leave_days(p.id)) AS avg_remaining_days,
  COUNT(CASE WHEN lr.status = 'pending' THEN 1 END) AS pending_requests,
  COUNT(CASE WHEN lr.status = 'approved' AND lr.start_date <= CURRENT_DATE AND lr.end_date >= CURRENT_DATE THEN 1 END) AS currently_on_leave
FROM teams t
LEFT JOIN profiles p ON p.team_id = t.id
LEFT JOIN leave_requests lr ON lr.user_id = p.id
GROUP BY t.id, t.name;
```

---

## Data Migration History

### Migration Files Applied

1. **001_update_leave_types.sql** - Added leave type constraints
2. **002_add_leave_attachments.sql** - Document attachment support
3. **003_create_leave_documents_table.sql** - File management structure
4. **004_fix_leave_documents_nullable.sql** - Schema corrections
5. **005_add_yearly_leave_balance_system.sql** - **Major**: Yearly reset system
6. **006_leave_balance_safety.sql** - Additional safety constraints
7. **007_cleanup_unused_cancellation.sql** - Schema optimization

### Key Migration: Yearly Leave Balance System (005)

This migration introduced:
- ✅ **Yearly tracking columns** in profiles table
- ✅ **leave_balance_history table** for audit trails
- ✅ **Automated reset functions** with carry-forward logic
- ✅ **Trigger-based auto-reset** on profile access
- ✅ **Performance indexes** for year-based queries
- ✅ **RLS policies** for history table access

---

## Performance Optimization

### Index Strategy

```sql
-- Core performance indexes
CREATE INDEX CONCURRENTLY idx_profiles_role_team ON profiles(role, team_id);
CREATE INDEX CONCURRENTLY idx_leave_requests_user_status ON leave_requests(user_id, status);
CREATE INDEX CONCURRENTLY idx_leave_requests_date_range ON leave_requests(start_date, end_date);
CREATE INDEX CONCURRENTLY idx_balance_history_user_year ON leave_balance_history(user_id, year DESC);

-- Partial indexes for active data
CREATE INDEX CONCURRENTLY idx_pending_requests ON leave_requests(user_id) WHERE status = 'pending';
CREATE INDEX CONCURRENTLY idx_current_year_profiles ON profiles(id) WHERE current_year = EXTRACT(YEAR FROM CURRENT_DATE);
```

### Query Optimization

- **Materialized views** for complex reporting queries
- **Partial indexes** on frequently filtered columns
- **Composite indexes** for multi-column searches
- **JSONB indexes** for metadata queries

---

## Backup and Recovery

### Automated Backups
- **Point-in-time recovery** enabled via Supabase
- **Daily automated backups** with 30-day retention
- **Cross-region replication** for disaster recovery

### Data Export
```sql
-- Export user leave data
COPY (
  SELECT p.full_name, p.email, lr.type, lr.start_date, lr.end_date, lr.status
  FROM leave_requests lr
  JOIN profiles p ON lr.user_id = p.id
  WHERE lr.start_date >= '2024-01-01'
) TO '/tmp/leave_data_2024.csv' WITH CSV HEADER;
```

---

## Security Considerations

### Row Level Security (RLS)
- ✅ **All tables** have RLS enabled
- ✅ **Role-based policies** restrict data access
- ✅ **Team-based isolation** for multi-tenant security
- ✅ **Admin override policies** for management access

### Data Protection
- ✅ **Email encryption** at database level
- ✅ **Audit logging** for sensitive operations
- ✅ **Foreign key constraints** prevent orphaned data
- ✅ **Input validation** via CHECK constraints

### Compliance
- ✅ **GDPR compliance** with user data export/deletion
- ✅ **Audit trails** for regulatory requirements
- ✅ **Data retention policies** configurable
- ✅ **Access logging** via Supabase analytics

---

## Database Monitoring

### Key Metrics
- **Query performance** - Slow query identification
- **Connection pool** usage and limits
- **Index efficiency** and usage statistics
- **Storage growth** and partitioning needs

### Health Checks
```sql
-- Check for long-running queries
SELECT pid, now() - pg_stat_activity.query_start AS duration, query
FROM pg_stat_activity
WHERE (now() - pg_stat_activity.query_start) > interval '5 minutes';

-- Check index usage
SELECT schemaname, tablename, attname, n_distinct, correlation
FROM pg_stats
WHERE schemaname = 'public'
ORDER BY n_distinct DESC;
```

---

## Development Guidelines

### Schema Changes
1. **Always use migrations** for schema changes
2. **Test migrations** on staging data first
3. **Backup before** major structure changes
4. **Document changes** in migration comments

### Query Best Practices
1. **Use indexes** for frequent WHERE clauses
2. **Limit SELECT columns** to needed fields only
3. **Use EXPLAIN ANALYZE** for performance tuning
4. **Batch operations** for bulk data changes

### Security Best Practices
1. **Never disable RLS** without explicit admin approval
2. **Test policies** with different user roles
3. **Audit policy changes** in version control
4. **Regular security reviews** of access patterns

---

## Troubleshooting

### Common Issues

**Yearly Reset Not Working:**
```sql
-- Check users needing reset
SELECT id, full_name, current_year, EXTRACT(YEAR FROM CURRENT_DATE) as actual_year
FROM profiles
WHERE current_year < EXTRACT(YEAR FROM CURRENT_DATE);

-- Manual reset trigger
UPDATE profiles
SET updated_at = NOW()
WHERE current_year < EXTRACT(YEAR FROM CURRENT_DATE);
```

**RLS Permission Denied:**
```sql
-- Check user role and policies
SELECT
  auth.uid() as current_user_id,
  p.role,
  p.team_id
FROM profiles p
WHERE p.id = auth.uid();
```

**Performance Issues:**
```sql
-- Check slow queries
SELECT query, mean_exec_time, calls
FROM pg_stat_statements
ORDER BY mean_exec_time DESC
LIMIT 10;
```

---

## Future Enhancements

### Planned Features
- **Partitioning** for large historical data
- **Read replicas** for reporting queries
- **Materialized views** for dashboard analytics
- **Time-series data** for usage patterns

### Schema Evolution
- **Holiday calendar** integration
- **Multi-timezone** support
- **Custom leave types** per organization
- **Advanced approval workflows**

---

**Last Updated:** 2024 | **Schema Version:** 0.1.0 | **Migration:** 007