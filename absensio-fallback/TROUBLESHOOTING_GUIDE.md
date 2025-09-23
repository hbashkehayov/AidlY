# Troubleshooting Guide - Absensio Leave Management System

## Overview

This comprehensive troubleshooting guide covers common issues, debugging techniques, and solutions for the Absensio Leave Management System. Use this guide to quickly identify and resolve problems in development, testing, and production environments.

## Quick Reference

### Emergency Procedures
- **System Down:** Check [System Status](#system-status-checks)
- **Database Issues:** See [Database Problems](#database-issues)
- **Authentication Failures:** Review [Authentication Issues](#authentication-issues)
- **Performance Problems:** Consult [Performance Issues](#performance-issues)

### Diagnostic Commands
```bash
# Health check
curl https://yourdomain.com/api/health

# Check logs
docker logs absensio-app

# Database connection test
npm run db:test

# Run diagnostics
npm run diagnostics
```

---

## System Status Checks

### Application Health Check

```bash
# Quick health verification
curl -f https://yourdomain.com/api/health || echo "Application down"

# Detailed health check
curl -s https://yourdomain.com/api/health | jq '.'
```

**Expected Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-10T10:00:00Z",
  "services": {
    "database": "up",
    "api": "up",
    "email": "up"
  },
  "version": "0.1.0"
}
```

### Service Status Verification

```bash
# Check all critical services
function check_services() {
  echo "🔍 Checking system status..."

  # Application server
  curl -s -o /dev/null -w "%{http_code}" https://yourdomain.com/ | grep -q "200" && echo "✅ App: OK" || echo "❌ App: FAIL"

  # Database (via API)
  curl -s https://yourdomain.com/api/health | jq -r '.services.database' | grep -q "up" && echo "✅ DB: OK" || echo "❌ DB: FAIL"

  # Email service
  curl -s https://yourdomain.com/api/health | jq -r '.services.email' | grep -q "up" && echo "✅ Email: OK" || echo "❌ Email: FAIL"
}
```

---

## Common Issues and Solutions

### 1. Application Won't Start

#### Issue: "Cannot connect to database"

**Symptoms:**
- Application fails to start
- Error: "Connection refused" or "Database connection failed"
- Health check returns 503

**Diagnosis:**
```bash
# Check environment variables
echo $NEXT_PUBLIC_SUPABASE_URL
echo $NEXT_PUBLIC_SUPABASE_ANON_KEY

# Test database connection
node -e "
const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
supabase.from('profiles').select('count').then(console.log).catch(console.error);
"
```

**Solutions:**
1. **Verify Environment Variables:**
   ```bash
   # Check .env.local file exists and has correct values
   cat .env.local | grep SUPABASE_URL

   # Ensure no trailing spaces or quotes
   sed 's/[[:space:]]*$//' .env.local > .env.local.clean
   mv .env.local.clean .env.local
   ```

2. **Check Supabase Project Status:**
   - Login to Supabase Dashboard
   - Verify project is not paused
   - Check API settings and keys

3. **Network Connectivity:**
   ```bash
   # Test connectivity to Supabase
   curl -v https://your-project.supabase.co/rest/v1/

   # Check DNS resolution
   nslookup your-project.supabase.co
   ```

#### Issue: "Port already in use"

**Symptoms:**
- Error: "EADDRINUSE: address already in use :::3000"
- Application won't start on development

**Solutions:**
```bash
# Find process using port 3000
lsof -ti:3000

# Kill process using port
kill -9 $(lsof -ti:3000)

# Or use a different port
PORT=3001 npm run dev
```

#### Issue: "Module not found" errors

**Symptoms:**
- Import errors during startup
- "Cannot resolve module" messages

**Solutions:**
```bash
# Clear caches and reinstall
rm -rf .next node_modules package-lock.json
npm install

# Clear Next.js cache
rm -rf .next

# Check for duplicate dependencies
npm ls --depth=0
```

### 2. Authentication Issues

#### Issue: "Invalid JWT token" or "Authentication failed"

**Symptoms:**
- Users can't log in
- API returns 401 errors
- Session expires immediately

**Diagnosis:**
```bash
# Check JWT token in browser developer tools
# Application -> Cookies -> sb-*

# Test authentication endpoint
curl -X POST https://yourdomain.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'
```

**Solutions:**

1. **Token Expiration Issues:**
   ```typescript
   // Check token expiration in browser console
   const token = localStorage.getItem('sb-access-token');
   if (token) {
     const payload = JSON.parse(atob(token.split('.')[1]));
     console.log('Token expires:', new Date(payload.exp * 1000));
   }
   ```

2. **Supabase Configuration:**
   ```bash
   # Verify Supabase project settings
   # Check JWT expiry settings in Dashboard -> Authentication -> Settings
   # Ensure JWT secret is not rotated without updating app
   ```

3. **Cookie Issues:**
   ```typescript
   // Check cookie configuration in middleware
   // Ensure httpOnly and secure flags are correctly set
   // Verify sameSite settings for cross-domain
   ```

#### Issue: "User profile not found"

**Symptoms:**
- User logs in successfully but gets profile errors
- 404 errors for user data

**Solutions:**
```sql
-- Check if profile exists for user
SELECT * FROM profiles WHERE id = 'user-id-here';

-- Create missing profile
INSERT INTO profiles (id, email, full_name, role, annual_leave_days)
VALUES ('user-id', 'user@example.com', 'User Name', 'employee', 25);
```

### 3. Database Issues

#### Issue: "Row Level Security policy violated"

**Symptoms:**
- Users can't access their own data
- API returns empty results or 403 errors
- RLS blocking legitimate requests

**Diagnosis:**
```sql
-- Check RLS policies are enabled
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public';

-- Test policy with specific user
SET SESSION ROLE authenticated;
SET SESSION "request.jwt.claims" TO '{"sub":"user-id","role":"authenticated"}';
SELECT * FROM profiles WHERE id = 'user-id';
```

**Solutions:**
1. **Policy Debugging:**
   ```sql
   -- Temporarily disable RLS for testing (NEVER in production)
   ALTER TABLE profiles DISABLE ROW LEVEL SECURITY;

   -- Test query
   SELECT * FROM profiles WHERE id = 'user-id';

   -- Re-enable RLS
   ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
   ```

2. **Fix Common Policy Issues:**
   ```sql
   -- Ensure auth.uid() function works
   SELECT auth.uid();

   -- Update policy to handle null user
   DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
   CREATE POLICY "Users can view own profile" ON profiles
   FOR SELECT USING (auth.uid() IS NOT NULL AND auth.uid() = id);
   ```

#### Issue: "Yearly reset not working"

**Symptoms:**
- Leave balances not resetting on new year
- Users still have previous year's data
- Reset trigger not firing

**Diagnosis:**
```sql
-- Check current year settings
SELECT id, full_name, current_year, EXTRACT(YEAR FROM CURRENT_DATE) as actual_year
FROM profiles
WHERE current_year < EXTRACT(YEAR FROM CURRENT_DATE);

-- Check trigger exists
SELECT trigger_name, event_manipulation, event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'trigger_auto_reset_on_update';
```

**Solutions:**
```sql
-- Manual reset for specific user
SELECT reset_yearly_leave_balance('user-id', 5, 'admin-id');

-- Bulk reset for all users needing it
UPDATE profiles
SET updated_at = NOW()
WHERE current_year < EXTRACT(YEAR FROM CURRENT_DATE);

-- Verify reset function exists
SELECT routine_name FROM information_schema.routines
WHERE routine_name = 'reset_yearly_leave_balance';
```

### 4. Email Issues

#### Issue: "Email notifications not sending"

**Symptoms:**
- Users not receiving leave approval emails
- Email service returning errors
- SMTP connection failures

**Diagnosis:**
```bash
# Test email endpoint
curl -X POST https://yourdomain.com/api/test-email \
  -H "Content-Type: application/json" \
  -d '{"recipient":"test@example.com","template":"test_email"}'

# Check email service logs
grep -i "email" /var/log/app.log
```

**Solutions:**

1. **Resend API Configuration:**
   ```bash
   # Verify API key
   curl -X GET https://api.resend.com/domains \
     -H "Authorization: Bearer $RESEND_API_KEY"

   # Check domain verification
   # Login to Resend dashboard and verify domain status
   ```

2. **Email Template Issues:**
   ```typescript
   // Test email template rendering
   const emailService = new EmailService();
   const template = await emailService.renderTemplate('leave_approval', {
     user: { full_name: 'Test User' },
     leave_request: { type: 'paid', start_date: '2024-01-15' }
   });
   console.log(template);
   ```

3. **Rate Limiting:**
   ```bash
   # Check if hitting rate limits
   # Resend free tier: 100 emails/day
   # Implement queuing for high volume
   ```

### 5. Performance Issues

#### Issue: "Slow page load times"

**Symptoms:**
- Pages take >5 seconds to load
- Time to First Contentful Paint (FCP) >3s
- Large bundle sizes

**Diagnosis:**
```bash
# Analyze bundle size
npm run analyze

# Check lighthouse scores
npx lighthouse https://yourdomain.com --output=html --output-path=./lighthouse-report.html

# Monitor Core Web Vitals
# Use browser dev tools -> Lighthouse tab
```

**Solutions:**

1. **Bundle Optimization:**
   ```typescript
   // Implement code splitting
   const LazyComponent = lazy(() => import('./HeavyComponent'));

   // Use dynamic imports
   const heavyLibrary = await import('heavy-library');
   ```

2. **Database Query Optimization:**
   ```sql
   -- Check slow queries
   SELECT query, mean_exec_time, calls
   FROM pg_stat_statements
   ORDER BY mean_exec_time DESC
   LIMIT 10;

   -- Add missing indexes
   CREATE INDEX CONCURRENTLY idx_leave_requests_user_status
   ON leave_requests(user_id, status);
   ```

3. **Caching Implementation:**
   ```typescript
   // Add SWR caching
   import useSWR from 'swr';

   const { data, error } = useSWR('/api/user/profile', fetcher, {
     revalidateOnFocus: false,
     revalidateOnReconnect: false
   });
   ```

#### Issue: "High memory usage"

**Symptoms:**
- Application crashes with out of memory errors
- High memory consumption in production
- Slow garbage collection

**Diagnosis:**
```bash
# Monitor memory usage
node --inspect npm start
# Open chrome://inspect in browser

# Check for memory leaks
npm install -g clinic
clinic doctor -- node server.js
```

**Solutions:**
```typescript
// Fix common memory leaks
useEffect(() => {
  const interval = setInterval(() => {
    // Some recurring task
  }, 1000);

  // Always cleanup
  return () => clearInterval(interval);
}, []);

// Avoid creating functions in render
const memoizedCallback = useCallback(() => {
  // Callback logic
}, [dependency]);
```

---

## Development Issues

### 1. Hot Reload Not Working

**Symptoms:**
- Changes not reflected in browser
- Need to manually refresh
- Development server not updating

**Solutions:**
```bash
# Restart development server
npm run dev

# Clear Next.js cache
rm -rf .next

# Check for file watcher limits (Linux)
echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf
sudo sysctl -p
```

### 2. TypeScript Compilation Errors

**Symptoms:**
- Type errors preventing build
- "Cannot find module" errors
- Inconsistent type checking

**Solutions:**
```bash
# Clear TypeScript cache
rm -rf .next/cache

# Check TypeScript configuration
npx tsc --noEmit

# Update type definitions
npm update @types/node @types/react @types/react-dom

# Restart TypeScript server in VS Code
# Cmd+Shift+P -> "TypeScript: Restart TS Server"
```

### 3. CSS/Styling Issues

**Symptoms:**
- Styles not applying
- Tailwind classes not working
- CSS conflicts

**Solutions:**
```bash
# Rebuild Tailwind CSS
npx tailwindcss -i ./src/app/globals.css -o ./dist/output.css

# Check Tailwind configuration
npx tailwindcss-cli build src/styles/tailwind.css -o dist/tailwind.css

# Purge CSS cache
rm -rf .next/cache
```

---

## Production Issues

### 1. 500 Internal Server Error

**Symptoms:**
- Random 500 errors in production
- API endpoints failing
- Application crashes

**Diagnosis:**
```bash
# Check application logs
docker logs absensio-app --tail=100 -f

# Check error monitoring service (Sentry)
# Review error dashboard for stack traces

# Test specific endpoints
curl -v https://yourdomain.com/api/problematic-endpoint
```

**Solutions:**

1. **Error Boundary Implementation:**
   ```typescript
   // Add error boundaries to catch React errors
   <ErrorBoundary onError={logErrorToService}>
     <YourComponent />
   </ErrorBoundary>
   ```

2. **Improve Error Handling:**
   ```typescript
   // API route error handling
   export async function POST(request: NextRequest) {
     try {
       // API logic
     } catch (error) {
       console.error('API Error:', error);
       return NextResponse.json(
         { error: 'Internal server error' },
         { status: 500 }
       );
     }
   }
   ```

### 2. Memory Leaks in Production

**Symptoms:**
- Gradual memory increase
- Application becomes unresponsive
- Out of memory crashes

**Solutions:**
```bash
# Monitor memory usage
docker stats absensio-app

# Implement health checks with memory monitoring
# Set memory limits in Docker
docker run -m 512m absensio-app

# Restart application on memory threshold
if [ $(ps -o pid,vsz,comm | grep node | awk '{print $2}') -gt 1000000 ]; then
  pm2 restart absensio
fi
```

### 3. Database Connection Pool Exhaustion

**Symptoms:**
- "Too many connections" errors
- Slow API responses
- Connection timeouts

**Solutions:**
```javascript
// Configure connection pooling
const supabase = createClient(url, key, {
  db: {
    pool: {
      max: 20,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
});

// Implement connection retry logic
const retryConnection = async (fn, retries = 3) => {
  try {
    return await fn();
  } catch (error) {
    if (retries > 0 && error.message.includes('connection')) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      return retryConnection(fn, retries - 1);
    }
    throw error;
  }
};
```

---

## Testing Issues

### 1. Tests Failing After Code Changes

**Symptoms:**
- Previously passing tests now fail
- Integration tests timing out
- Mock setup errors

**Solutions:**
```bash
# Run specific test to isolate issue
npm test -- __tests__/specific-test.test.ts --verbose

# Clear Jest cache
npx jest --clearCache

# Run tests with debugging
npm test -- --runInBand --detectOpenHandles

# Update snapshots if needed
npm test -- --updateSnapshot
```

### 2. Supabase Mocking Issues

**Symptoms:**
- Tests can't connect to database
- Mock setup failing
- Authentication errors in tests

**Solutions:**
```typescript
// Proper Supabase mocking
jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => ({
    auth: {
      getUser: jest.fn(() => Promise.resolve({
        data: { user: { id: 'test-user' } },
        error: null
      }))
    },
    from: jest.fn(() => ({
      select: jest.fn(() => Promise.resolve({ data: [], error: null })),
      insert: jest.fn(() => Promise.resolve({ data: {}, error: null }))
    }))
  }))
}));
```

---

## Monitoring and Alerting

### Setting Up Monitoring

```bash
# Install monitoring tools
npm install @sentry/nextjs

# Configure monitoring
# sentry.client.config.js
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 1.0,
});
```

### Log Analysis

```bash
# Analyze application logs
grep -i "error" /var/log/app.log | tail -20

# Check for specific patterns
grep -E "(failed|timeout|connection)" /var/log/app.log

# Monitor real-time logs
tail -f /var/log/app.log | grep -E "(error|warn)"
```

### Performance Monitoring

```typescript
// Add performance monitoring
export function performanceMiddleware(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.url} - ${duration}ms`);

    if (duration > 5000) {
      console.warn(`Slow request: ${req.url} took ${duration}ms`);
    }
  });

  next();
}
```

---

## Preventive Measures

### Health Checks

```typescript
// Implement comprehensive health checks
export async function GET() {
  const checks = await Promise.allSettled([
    checkDatabase(),
    checkEmailService(),
    checkExternalAPIs(),
    checkMemoryUsage(),
    checkDiskSpace()
  ]);

  const healthy = checks.every(check => check.status === 'fulfilled');

  return NextResponse.json({
    status: healthy ? 'healthy' : 'unhealthy',
    checks: checks.map((check, index) => ({
      name: ['database', 'email', 'apis', 'memory', 'disk'][index],
      status: check.status,
      error: check.status === 'rejected' ? check.reason : null
    })),
    timestamp: new Date().toISOString()
  }, { status: healthy ? 200 : 503 });
}
```

### Automated Testing

```yaml
# .github/workflows/health-check.yml
name: Health Check
on:
  schedule:
    - cron: '*/5 * * * *' # Every 5 minutes

jobs:
  health-check:
    runs-on: ubuntu-latest
    steps:
      - name: Check application health
        run: |
          response=$(curl -s -o /dev/null -w "%{http_code}" https://yourdomain.com/api/health)
          if [ $response -ne 200 ]; then
            echo "Health check failed with status $response"
            # Send alert to team
            exit 1
          fi
```

### Backup Verification

```bash
#!/bin/bash
# backup-verification.sh

echo "🔍 Verifying backup integrity..."

# Check database backup
pg_dump --schema-only $DATABASE_URL > schema_backup.sql
if [ $? -eq 0 ]; then
  echo "✅ Database backup: OK"
else
  echo "❌ Database backup: FAILED"
fi

# Check application files backup
tar -tf app_backup.tar.gz > /dev/null 2>&1
if [ $? -eq 0 ]; then
  echo "✅ Application backup: OK"
else
  echo "❌ Application backup: FAILED"
fi
```

---

## Emergency Procedures

### System Recovery

```bash
#!/bin/bash
# emergency-recovery.sh

echo "🚨 Starting emergency recovery procedure..."

# Step 1: Check system status
curl -f https://yourdomain.com/api/health || echo "System is down"

# Step 2: Restart application
docker restart absensio-app
sleep 30

# Step 3: Verify recovery
curl -f https://yourdomain.com/api/health && echo "✅ System recovered" || echo "❌ Recovery failed"

# Step 4: Notify team
curl -X POST $SLACK_WEBHOOK -d '{"text":"System recovery attempted"}'
```

### Database Recovery

```sql
-- Emergency database recovery
-- 1. Check database connectivity
SELECT 1;

-- 2. Check critical tables
SELECT COUNT(*) FROM profiles;
SELECT COUNT(*) FROM leave_requests;

-- 3. Verify RLS policies
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public';

-- 4. Check for corrupted data
SELECT id, email FROM profiles WHERE email IS NULL OR email = '';

-- 5. Restore from backup if needed
-- pg_restore -d database_name backup_file.sql
```

### Rollback Procedures

```bash
# Application rollback
git log --oneline -10  # Find last good commit
git checkout HEAD~1    # Rollback one commit
npm run build
npm run deploy

# Database rollback
# Run down migration for last schema change
npx supabase migration down

# Verify rollback
curl https://yourdomain.com/api/health
```

---

## Documentation and Support

### Log Collection

```bash
# Collect logs for support
mkdir -p /tmp/absensio-logs
cp /var/log/app.log /tmp/absensio-logs/
docker logs absensio-app > /tmp/absensio-logs/docker.log
npm run test:ci > /tmp/absensio-logs/test.log 2>&1
tar -czf absensio-support-$(date +%Y%m%d-%H%M%S).tar.gz /tmp/absensio-logs/
```

### Issue Reporting Template

```markdown
**Issue Description:**
Brief description of the problem

**Environment:**
- Environment: [Development/Staging/Production]
- Browser: [Chrome 91, Firefox 89, etc.]
- OS: [Windows 10, macOS 11, Ubuntu 20.04]
- Node Version: [18.x]

**Steps to Reproduce:**
1. Step one
2. Step two
3. Step three

**Expected Behavior:**
What should happen

**Actual Behavior:**
What actually happens

**Error Messages:**
```
Paste any error messages here
```

**Additional Context:**
- Recent changes made
- Workarounds attempted
- Impact assessment

**Logs:**
Attach relevant log files
```

---

## Contact and Escalation

### Support Levels

1. **Level 1 (Self-Service):**
   - Use this troubleshooting guide
   - Check documentation
   - Search GitHub issues

2. **Level 2 (Development Team):**
   - Create GitHub issue with template
   - Include logs and reproduction steps
   - Tag appropriate team members

3. **Level 3 (Emergency):**
   - System completely down
   - Security incident
   - Data loss concern

### Emergency Contacts

- **Development Team:** GitHub issues
- **Infrastructure:** DevOps team
- **Security Incidents:** security@company.com
- **Business Critical:** Phone escalation

---

**Last Updated:** 2024 | **Guide Version:** 0.1.0 | **Support Level:** Production-Ready