# Failed Tests Analysis

## Summary
**Total Failed Tests:** 70 out of 430 tests
**Failed Test Suites:** 9 unique test files (some run twice in coverage)

## Detailed Failure Analysis

### 1. ❌ **E2E Test: employee-journey.spec.ts**
**Failure Reason:** Playwright/Jest Conflict
- **Issue:** Playwright tests should not be run with Jest
- **Error:** "Playwright Test needs to be invoked via 'npx playwright test' and excluded from Jest test runs"
- **Solution:** Need to exclude E2E tests from Jest configuration or move to separate directory

### 2. ❌ **Hook Test: use-leave-balance.test.js** (2 failures)
**Failure Reason:** Mock Expectations Not Met
- **Failed Tests:**
  1. "should handle API error and fallback to calculating from requests"
  2. "should handle errors in triggerReset gracefully"
- **Issue:** MSW interceptors conflict with mock expectations
- **Error:** Mock functions not being called as expected due to MSW handling requests
- **Solution:** Either use MSW OR mock functions, not both

### 3. ❌ **Component Test: stats-cards.test.tsx** (2 failures)
**Failure Reason:** Component Rendering Differences
- **Failed Tests:**
  1. "should render team lead stats cards" - Can't find "Pending Requests"
  2. "should handle accountant role" - Can't find "Total Employees"
- **Issue:** Component renders different content based on role logic
- **Solution:** Check actual component implementation for correct role-based rendering

### 4. ❌ **API Route Tests (Multiple Files)**

#### **leave-requests-routes.test.ts** (24 failures)
**Failure Reason:** Missing Route Handler Exports
- **Issue:** Trying to import route handlers that don't exist or aren't exported
- **Error:** "Cannot find module" or undefined route functions
- **Affected Functions:**
  - `POST /api/leave-requests/[id]/approve/route`
  - `POST /api/leave-requests/[id]/reject/route`
  - `DELETE /api/leave-requests/[id]/cancel/route`
  - `POST /api/leave-requests/upload/route`

#### **leave-balance-routes.test.ts** (10 failures)
**Failure Reason:** Missing or Incorrect Route Exports
- **Issue:** Route handlers not properly exported or don't exist
- **Affected Routes:**
  - `GET /api/leave-balance/check-yearly-reset/route`
  - `GET /api/leave-balance/reset/route`
  - `POST /api/leave-balance/reset/route`

#### **notifications-routes.test.ts** (6 failures)
**Failure Reason:** Missing Route Implementations
- **Issue:** Notification route handlers not found
- **Affected Routes:**
  - `POST /api/notifications/send-reminders/route`
  - `POST /api/test-email/route`

### 5. ❌ **Integration Test: leave-requests.test.ts** (3 failures)
**Failure Reason:** Supabase Connection Issues
- **Failed Tests:**
  1. "should cancel pending request by owner"
  2. "should return 401 for unauthenticated requests"
  3. "should return 404 for non-existent request"
- **Issue:** Tests trying to connect to actual Supabase instance
- **Error:** Network/authentication failures
- **Solution:** Need proper Supabase mocking or test database

### 6. ❌ **Utility Tests with Missing Functions**

#### **working-days-complete.test.ts** (Multiple failures)
**Failure Reason:** Functions Don't Exist
- **Missing Functions:**
  - `getNextWorkingDay`
  - `getPreviousWorkingDay`
  - `addWorkingDays`
  - `subtractWorkingDays`
  - `getWorkingDaysInMonth`
  - `getWorkingDaysInYear`
  - `formatHoliday`
- **Issue:** Test file expects functions that aren't implemented in working-days.ts
- **Solution:** Either implement these functions or remove tests

#### **auth-complete.test.ts** (12 failures)
**Failure Reason:** Missing Auth Functions
- **Missing Functions:**
  - `getUserRole`
  - `hasPermission`
  - `canApproveLeaveRequest`
  - `canViewAllRequests`
  - `canManageUsers`
  - `canViewReports`
  - `isAdmin`
  - `isTeamLead`
  - `isAccountant`
  - `isEmployee`
- **Issue:** Tests written for functions that don't exist in auth.ts
- **Solution:** Implement these helper functions or remove tests

## Summary by Category

### Import/Module Errors (45+ failures)
- API route handlers not exported or don't exist
- Utility functions not implemented
- Incorrect import paths

### Mock/Integration Issues (10+ failures)
- MSW vs Jest mock conflicts
- Supabase connection attempts in tests
- Async handling problems

### Component Rendering Issues (5+ failures)
- Role-based rendering not matching expectations
- DOM queries failing to find expected text

### Configuration Issues (5+ failures)
- Playwright tests in Jest suite
- Test environment conflicts

## Recommended Fixes Priority

1. **High Priority - Quick Fixes:**
   - Exclude E2E tests from Jest configuration
   - Fix component test assertions to match actual rendering

2. **Medium Priority - Module Issues:**
   - Check if API route handlers are properly exported
   - Implement missing utility functions or adjust tests

3. **Low Priority - Refactoring:**
   - Resolve MSW vs mock conflicts
   - Improve Supabase mocking strategy
   - Separate integration tests from unit tests

## Commands to Debug Specific Failures

```bash
# Test individual files to see specific errors
npm test __tests__/unit/api/leave-balance-routes.test.ts -- --verbose
npm test __tests__/unit/lib/auth-complete.test.ts -- --verbose
npm test __tests__/unit/lib/utils/working-days-complete.test.ts -- --verbose

# Check if files exist
ls src/app/api/leave-requests/*/route.ts
ls src/app/api/leave-balance/*/route.ts
ls src/app/api/notifications/*/route.ts
```

## Root Causes

1. **Tests written for ideal implementation** - Many tests assume functions exist that haven't been implemented
2. **Mixed testing strategies** - Using both MSW and manual mocks causes conflicts
3. **Missing exports** - API route handlers may exist but aren't properly exported
4. **Environment mismatches** - Tests expect different environments (Node vs Browser)
5. **Incomplete implementations** - Some features have tests but no actual code