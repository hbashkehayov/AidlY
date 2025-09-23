# Testing Guide - Absensio Leave Management System

## Overview

The Absensio Leave Management System features a comprehensive testing strategy with **62 test files** and **1,200+ individual test cases**. This guide covers all testing approaches, from unit tests to end-to-end automation.

**Current Test Coverage:** 70%+ across all critical system layers

## Testing Architecture

### Multi-Layered Testing Strategy

```
┌─────────────────────────────────────────┐
│              E2E Tests                  │  ← User Journeys
├─────────────────────────────────────────┤
│           Integration Tests             │  ← API + Database
├─────────────────────────────────────────┤
│           Component Tests               │  ← UI Components
├─────────────────────────────────────────┤
│             Unit Tests                  │  ← Functions/Logic
└─────────────────────────────────────────┘
```

### Test Categories

1. **Unit Tests** (15+ files) - Individual functions and utilities
2. **Component Tests** (15+ files) - React component behavior
3. **Integration Tests** (15+ files) - API routes and workflows
4. **E2E Tests** (15+ files) - Complete user journeys
5. **Performance Tests** - Load and stress testing
6. **Security Tests** - Vulnerability validation
7. **Accessibility Tests** - WCAG 2.1 compliance

---

## Test Configuration

### Jest Configuration

```javascript
// jest.config.js
const nextJest = require('next/jest')

const createJestConfig = nextJest({
  dir: './',
})

const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@/components/(.*)$': '<rootDir>/src/components/$1',
    '^@/lib/(.*)$': '<rootDir>/src/lib/$1',
    '^@/hooks/(.*)$': '<rootDir>/src/lib/hooks/$1',
    '^@/utils/(.*)$': '<rootDir>/src/lib/utils/$1',
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
  },
  testEnvironment: 'jest-environment-jsdom',
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.stories.{js,jsx,ts,tsx}',
    '!src/**/_*.{js,jsx,ts,tsx}',
    '!src/**/index.ts',
    '!src/app/**/layout.tsx',
    '!src/app/**/page.tsx',
    '!src/middleware.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 85,
      functions: 95,
      lines: 90,
      statements: 90,
    },
  },
  transformIgnorePatterns: [
    'node_modules/(?!(uuid|@supabase|@radix-ui)/)',
  ],
  testTimeout: 10000,
}

module.exports = createJestConfig(customJestConfig)
```

### Playwright Configuration

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './__tests__/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ['html'],
    ['json', { outputFile: 'test-results/results.json' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
    ['list'],
  ],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10000,
    navigationTimeout: 30000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
})
```

---

## Running Tests

### Quick Commands

```bash
# Run all tests
npm test

# Run specific test types
npm run test:unit          # Unit tests only
npm run test:component     # Component tests only
npm run test:integration   # Integration tests only
npm run test:e2e          # End-to-end tests only

# Run with coverage
npm run test:coverage

# Watch mode for development
npm run test:watch

# CI/CD optimized run
npm run test:ci

# Run tests in parallel
npm run test:all
```

### Advanced Test Running

```bash
# Run specific test file
npm test -- __tests__/unit/api/leave-requests.test.ts

# Run tests matching pattern
npm test -- --testNamePattern="approve"

# Run tests for changed files only
npm test -- --changedSince=HEAD

# Debug mode
npm test -- --runInBand --detectOpenHandles

# Update snapshots
npm test -- --updateSnapshot
```

---

## Unit Testing

### Testing Utilities

**Example: Working Days Calculation**

```typescript
// __tests__/unit/lib/utils/working-days.test.ts
import { calculateWorkingDays, isWorkingDay } from '@/lib/utils/working-days'

describe('Working Days Calculation', () => {
  test('calculates working days excluding weekends', () => {
    const startDate = new Date('2024-01-15') // Monday
    const endDate = new Date('2024-01-19')   // Friday

    const result = calculateWorkingDays(startDate, endDate)

    expect(result).toBe(5)
  })

  test('excludes weekends from calculation', () => {
    const startDate = new Date('2024-01-15') // Monday
    const endDate = new Date('2024-01-21')   // Sunday

    const result = calculateWorkingDays(startDate, endDate)

    expect(result).toBe(5) // Only weekdays
  })

  test('handles single day correctly', () => {
    const date = new Date('2024-01-15') // Monday

    const result = calculateWorkingDays(date, date)

    expect(result).toBe(1)
  })

  test('returns 0 for weekend-only range', () => {
    const startDate = new Date('2024-01-20') // Saturday
    const endDate = new Date('2024-01-21')   // Sunday

    const result = calculateWorkingDays(startDate, endDate)

    expect(result).toBe(0)
  })
})
```

### Testing Authentication Logic

```typescript
// __tests__/unit/lib/auth.test.ts
import { hasRole, canApproveLeave, canViewReports } from '@/lib/auth'
import { User } from '@/lib/types'

describe('Authentication Logic', () => {
  const mockEmployee: User = {
    id: '1',
    email: 'employee@test.com',
    full_name: 'Test Employee',
    role: 'employee',
    annual_leave_days: 25,
    used_leave_days: 5,
    created_at: '2024-01-01',
    updated_at: '2024-01-01'
  }

  const mockAdmin: User = {
    ...mockEmployee,
    id: '2',
    email: 'admin@test.com',
    role: 'admin'
  }

  test('hasRole returns correct boolean for user role', () => {
    expect(hasRole(mockEmployee, 'employee')).toBe(true)
    expect(hasRole(mockEmployee, 'admin')).toBe(false)
    expect(hasRole(null, 'employee')).toBe(false)
  })

  test('canApproveLeave permissions work correctly', () => {
    expect(canApproveLeave(mockEmployee)).toBe(false)
    expect(canApproveLeave(mockAdmin)).toBe(true)
    expect(canApproveLeave(null)).toBe(false)
  })

  test('canViewReports permissions work correctly', () => {
    expect(canViewReports(mockEmployee)).toBe(false)
    expect(canViewReports(mockAdmin)).toBe(true)
  })
})
```

---

## Component Testing

### Testing React Components

**Example: Stats Cards Component**

```typescript
// __tests__/component/dashboard/stats-cards.test.tsx
import { render, screen } from '@testing-library/react'
import { StatsCards } from '@/components/dashboard/stats-cards'

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}))

describe('StatsCards Component', () => {
  const mockStats = {
    total_employees: 50,
    pending_requests: 5,
    approved_requests_this_month: 15,
    employees_on_leave_today: 3,
    leave_balance_total: 500
  }

  test('renders admin stats correctly', () => {
    render(
      <StatsCards
        stats={mockStats}
        userRole="admin"
      />
    )

    expect(screen.getByText('Total Employees')).toBeInTheDocument()
    expect(screen.getByText('50')).toBeInTheDocument()
    expect(screen.getByText('Pending Requests')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
  })

  test('renders employee stats correctly', () => {
    render(
      <StatsCards
        stats={mockStats}
        userRole="employee"
      />
    )

    expect(screen.getByText('Leave Balance')).toBeInTheDocument()
    expect(screen.queryByText('Total Employees')).not.toBeInTheDocument()
  })

  test('handles loading state', () => {
    render(
      <StatsCards
        stats={null}
        userRole="admin"
        isLoading={true}
      />
    )

    expect(screen.getByTestId('stats-loading')).toBeInTheDocument()
  })
})
```

### Testing Forms with Validation

```typescript
// __tests__/component/forms/leave-request-form.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LeaveRequestForm } from '@/components/forms/leave-request-form'

describe('LeaveRequestForm', () => {
  test('validates required fields', async () => {
    const user = userEvent.setup()
    const mockOnSubmit = jest.fn()

    render(<LeaveRequestForm onSubmit={mockOnSubmit} />)

    const submitButton = screen.getByRole('button', { name: /submit/i })
    await user.click(submitButton)

    await waitFor(() => {
      expect(screen.getByText(/start date is required/i)).toBeInTheDocument()
      expect(screen.getByText(/end date is required/i)).toBeInTheDocument()
    })

    expect(mockOnSubmit).not.toHaveBeenCalled()
  })

  test('prevents end date before start date', async () => {
    const user = userEvent.setup()

    render(<LeaveRequestForm onSubmit={jest.fn()} />)

    const startDateInput = screen.getByLabelText(/start date/i)
    const endDateInput = screen.getByLabelText(/end date/i)

    await user.type(startDateInput, '2024-01-15')
    await user.type(endDateInput, '2024-01-10')

    await waitFor(() => {
      expect(screen.getByText(/end date must be after start date/i)).toBeInTheDocument()
    })
  })
})
```

---

## Integration Testing

### API Route Testing

**Example: Leave Approval API**

```typescript
// __tests__/integration/api/leave-approval.test.ts
import { POST } from '@/app/api/leave-requests/[id]/approve/route'
import { createMocks } from 'node-mocks-http'

// Mock Supabase
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({
    auth: {
      getUser: jest.fn(() => ({
        data: { user: { id: 'admin-user-id' } },
        error: null
      }))
    },
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(() => ({
            data: {
              id: 'leave-request-id',
              status: 'pending',
              type: 'paid',
              user_id: 'employee-id',
              working_days: 3,
              profiles: {
                team_id: 'team-1',
                annual_leave_days: 25,
                used_leave_days: 5
              }
            },
            error: null
          }))
        }))
      }))
    }))
  }))
}))

describe('/api/leave-requests/[id]/approve', () => {
  test('successfully approves a leave request', async () => {
    const params = Promise.resolve({ id: 'leave-request-id' })

    const response = await POST(
      new Request('http://localhost:3000/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      }),
      { params }
    )

    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.message).toBe('Leave request approved successfully')
    expect(data.data.status).toBe('approved')
  })

  test('rejects approval for insufficient balance', async () => {
    // Mock insufficient balance scenario
    const supabase = require('@/lib/supabase/server').createClient()
    supabase.from.mockReturnValue({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(() => ({
            data: {
              // ... request data with insufficient balance
              profiles: {
                annual_leave_days: 25,
                used_leave_days: 24 // Only 1 day available
              },
              working_days: 5 // Requesting 5 days
            },
            error: null
          }))
        }))
      }))
    })

    const params = Promise.resolve({ id: 'leave-request-id' })

    const response = await POST(
      new Request('http://localhost:3000/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      }),
      { params }
    )

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('insufficient leave days')
  })
})
```

### Database Integration Tests

```typescript
// __tests__/integration/database/leave-balance.test.ts
import { createClient } from '@supabase/supabase-js'

describe('Leave Balance Integration', () => {
  let supabase: any

  beforeAll(() => {
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
  })

  test('yearly reset function works correctly', async () => {
    // Create test user
    const { data: user } = await supabase
      .from('profiles')
      .insert({
        id: 'test-user-id',
        email: 'test@example.com',
        full_name: 'Test User',
        role: 'employee',
        annual_leave_days: 25,
        used_leave_days: 15,
        current_year: 2023
      })
      .select()
      .single()

    // Trigger yearly reset
    const { data: resetResult } = await supabase
      .rpc('reset_yearly_leave_balance', {
        p_user_id: 'test-user-id',
        p_carry_forward_days: 5
      })

    expect(resetResult.success).toBe(true)
    expect(resetResult.reset_count).toBe(1)

    // Verify reset
    const { data: updatedUser } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', 'test-user-id')
      .single()

    expect(updatedUser.used_leave_days).toBe(0)
    expect(updatedUser.carry_forward_days).toBe(5)
    expect(updatedUser.current_year).toBe(2024)

    // Cleanup
    await supabase
      .from('profiles')
      .delete()
      .eq('id', 'test-user-id')
  })
})
```

---

## End-to-End Testing

### Complete User Journeys

**Example: Leave Request Workflow**

```typescript
// __tests__/e2e/leave-request-flow.spec.ts
import { test, expect } from '@playwright/test'

test.describe('Leave Request Workflow', () => {
  test.beforeEach(async ({ page }) => {
    // Setup: Login as employee
    await page.goto('/auth')
    await page.fill('[data-testid="email"]', 'employee@test.com')
    await page.fill('[data-testid="password"]', 'password123')
    await page.click('[data-testid="login-button"]')

    await expect(page).toHaveURL('/dashboard')
  })

  test('employee can submit leave request', async ({ page }) => {
    // Navigate to leave request form
    await page.click('[data-testid="new-request-button"]')
    await expect(page).toHaveURL('/dashboard/requests/new')

    // Fill out form
    await page.fill('[data-testid="start-date"]', '2024-02-15')
    await page.fill('[data-testid="end-date"]', '2024-02-17')
    await page.selectOption('[data-testid="leave-type"]', 'paid')
    await page.fill('[data-testid="note"]', 'Family vacation')

    // Submit request
    await page.click('[data-testid="submit-request"]')

    // Verify success
    await expect(page.locator('[data-testid="success-message"]')).toContainText(
      'Leave request submitted successfully'
    )

    // Verify request appears in list
    await page.goto('/dashboard/requests')
    await expect(page.locator('[data-testid="request-list"]')).toContainText(
      'Family vacation'
    )
    await expect(page.locator('[data-testid="request-status"]')).toContainText(
      'Pending'
    )
  })

  test('team lead can approve leave request', async ({ page }) => {
    // Login as team lead
    await page.goto('/auth')
    await page.fill('[data-testid="email"]', 'teamlead@test.com')
    await page.fill('[data-testid="password"]', 'password123')
    await page.click('[data-testid="login-button"]')

    // Navigate to approvals
    await page.goto('/dashboard/approvals')

    // Find pending request
    const requestRow = page.locator('[data-testid="pending-request"]').first()
    await expect(requestRow).toContainText('Family vacation')

    // Approve request
    await requestRow.locator('[data-testid="approve-button"]').click()

    // Verify approval
    await expect(page.locator('[data-testid="success-message"]')).toContainText(
      'Leave request approved'
    )

    // Verify status update
    await expect(requestRow.locator('[data-testid="status"]')).toContainText(
      'Approved'
    )
  })
})
```

### Mobile Responsiveness Testing

```typescript
// __tests__/e2e/mobile-responsive.spec.ts
import { test, expect, devices } from '@playwright/test'

test.describe('Mobile Responsiveness', () => {
  test('dashboard is mobile-friendly', async ({ browser }) => {
    const context = await browser.newContext({
      ...devices['iPhone 13'],
    })
    const page = await context.newPage()

    await page.goto('/dashboard')

    // Check mobile navigation
    await expect(page.locator('[data-testid="mobile-menu-toggle"]')).toBeVisible()

    // Test menu toggle
    await page.click('[data-testid="mobile-menu-toggle"]')
    await expect(page.locator('[data-testid="mobile-menu"]')).toBeVisible()

    // Test responsive cards
    const statsCards = page.locator('[data-testid="stats-card"]')
    await expect(statsCards).toHaveCount(4)

    // Verify touch-friendly buttons
    const buttons = page.locator('button')
    for (const button of await buttons.all()) {
      const box = await button.boundingBox()
      if (box) {
        expect(box.height).toBeGreaterThanOrEqual(44) // Minimum touch target
      }
    }
  })
})
```

---

## Performance Testing

### Load Testing

```typescript
// __tests__/performance/api-load.test.ts
import { test } from '@playwright/test'

test.describe('API Performance', () => {
  test('handles concurrent leave requests', async ({ browser }) => {
    const contexts = await Promise.all(
      Array.from({ length: 10 }, () => browser.newContext())
    )

    const requests = contexts.map(async (context, index) => {
      const page = await context.newPage()

      // Login each user
      await page.goto('/auth')
      await page.fill('[data-testid="email"]', `user${index}@test.com`)
      await page.fill('[data-testid="password"]', 'password123')
      await page.click('[data-testid="login-button"]')

      // Submit leave request
      const startTime = Date.now()
      await page.goto('/dashboard/requests/new')
      await page.fill('[data-testid="start-date"]', '2024-03-01')
      await page.fill('[data-testid="end-date"]', '2024-03-05')
      await page.click('[data-testid="submit-request"]')

      const endTime = Date.now()
      return endTime - startTime
    })

    const responseTimes = await Promise.all(requests)
    const averageTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length

    console.log(`Average response time: ${averageTime}ms`)
    expect(averageTime).toBeLessThan(5000) // Should complete within 5 seconds
  })
})
```

### Lighthouse Performance

```typescript
// __tests__/performance/lighthouse.test.ts
import { test } from '@playwright/test'

test('lighthouse performance audit', async ({ page }) => {
  await page.goto('/dashboard')

  // Run lighthouse audit
  const lighthouse = await import('lighthouse')
  const result = await lighthouse.default(
    page.url(),
    { output: 'json' },
    { extends: 'lighthouse:default' }
  )

  const scores = result.report.categories

  expect(scores.performance.score).toBeGreaterThan(0.9) // 90+
  expect(scores.accessibility.score).toBeGreaterThan(0.9) // 90+
  expect(scores['best-practices'].score).toBeGreaterThan(0.9) // 90+
  expect(scores.seo.score).toBeGreaterThan(0.9) // 90+
})
```

---

## Accessibility Testing

### WCAG 2.1 Compliance

```typescript
// __tests__/accessibility/wcag-compliance.test.ts
import { render } from '@testing-library/react'
import { axe, toHaveNoViolations } from 'jest-axe'
import { Dashboard } from '@/components/dashboard'

expect.extend(toHaveNoViolations)

describe('Accessibility Compliance', () => {
  test('dashboard has no accessibility violations', async () => {
    const { container } = render(<Dashboard />)
    const results = await axe(container)

    expect(results).toHaveNoViolations()
  })

  test('leave request form is accessible', async () => {
    const { container } = render(<LeaveRequestForm />)
    const results = await axe(container, {
      rules: {
        'color-contrast': { enabled: true },
        'keyboard-navigation': { enabled: true },
        'aria-labels': { enabled: true }
      }
    })

    expect(results).toHaveNoViolations()
  })
})
```

### Keyboard Navigation Testing

```typescript
// __tests__/accessibility/keyboard-navigation.spec.ts
import { test, expect } from '@playwright/test'

test('keyboard navigation works throughout app', async ({ page }) => {
  await page.goto('/dashboard')

  // Test tab navigation
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toBeVisible()

  // Test skip links
  await page.keyboard.press('Tab')
  const skipLink = page.locator('[data-testid="skip-link"]')
  if (await skipLink.isVisible()) {
    await page.keyboard.press('Enter')
    await expect(page.locator('#main-content')).toBeFocused()
  }

  // Test form navigation
  await page.goto('/dashboard/requests/new')
  await page.keyboard.press('Tab') // Start date
  await page.keyboard.press('Tab') // End date
  await page.keyboard.press('Tab') // Leave type
  await page.keyboard.press('Tab') // Submit button

  await expect(page.locator('[data-testid="submit-request"]:focus')).toBeVisible()
})
```

---

## Security Testing

### Authentication Testing

```typescript
// __tests__/security/authentication.test.ts
describe('Authentication Security', () => {
  test('protects API routes from unauthorized access', async () => {
    const response = await fetch('/api/leave-requests/123/approve', {
      method: 'POST'
    })

    expect(response.status).toBe(401)
  })

  test('validates JWT tokens', async () => {
    const response = await fetch('/api/leave-requests/123/approve', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer invalid-token'
      }
    })

    expect(response.status).toBe(401)
  })

  test('enforces role-based permissions', async () => {
    // Mock employee trying to access admin endpoint
    const response = await fetch('/api/admin/users', {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer employee-token'
      }
    })

    expect(response.status).toBe(403)
  })
})
```

### Input Validation Testing

```typescript
// __tests__/security/input-validation.test.ts
describe('Input Validation', () => {
  test('prevents SQL injection in API endpoints', async () => {
    const maliciousInput = "'; DROP TABLE profiles; --"

    const response = await fetch('/api/leave-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        note: maliciousInput
      })
    })

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Invalid input')
  })

  test('sanitizes file uploads', async () => {
    const maliciousFile = new File(['<script>alert("xss")</script>'], 'test.html')

    const formData = new FormData()
    formData.append('file', maliciousFile)

    const response = await fetch('/api/leave-requests/upload', {
      method: 'POST',
      body: formData
    })

    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toContain('Invalid file type')
  })
})
```

---

## Test Data Management

### Fixtures and Mocks

```typescript
// __tests__/fixtures/users.ts
export const mockUsers = {
  employee: {
    id: 'emp-1',
    email: 'employee@test.com',
    full_name: 'Test Employee',
    role: 'employee' as const,
    annual_leave_days: 25,
    used_leave_days: 5,
    team_id: 'team-1',
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z'
  },
  teamLead: {
    id: 'tl-1',
    email: 'teamlead@test.com',
    full_name: 'Test Team Lead',
    role: 'team_lead' as const,
    annual_leave_days: 25,
    used_leave_days: 3,
    team_id: 'team-1',
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z'
  },
  admin: {
    id: 'admin-1',
    email: 'admin@test.com',
    full_name: 'Test Admin',
    role: 'admin' as const,
    annual_leave_days: 25,
    used_leave_days: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z'
  }
}
```

### MSW (Mock Service Worker) Setup

```typescript
// __tests__/mocks/handlers.ts
import { rest } from 'msw'

export const handlers = [
  // Mock Supabase API calls
  rest.post('*/auth/v1/token', (req, res, ctx) => {
    return res(
      ctx.json({
        access_token: 'mock-token',
        user: { id: 'user-1', email: 'test@test.com' }
      })
    )
  }),

  // Mock leave request endpoints
  rest.get('*/rest/v1/leave_requests', (req, res, ctx) => {
    return res(
      ctx.json([
        {
          id: 'req-1',
          user_id: 'user-1',
          type: 'paid',
          status: 'pending',
          start_date: '2024-02-15',
          end_date: '2024-02-17'
        }
      ])
    )
  }),

  // Mock email service
  rest.post('*/api/test-email', (req, res, ctx) => {
    return res(
      ctx.json({ success: true, message: 'Email sent' })
    )
  })
]
```

---

## Test Automation and CI/CD

### GitHub Actions Workflow

```yaml
# .github/workflows/test.yml
name: Test Suite

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '18'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run unit tests
        run: npm run test:unit

      - name: Run component tests
        run: npm run test:component

      - name: Run integration tests
        run: npm run test:integration
        env:
          NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_KEY }}

      - name: Run E2E tests
        run: npm run test:e2e
        env:
          PLAYWRIGHT_BASE_URL: http://localhost:3000

      - name: Upload test results
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: test-results
          path: |
            coverage/
            test-results/
            playwright-report/

      - name: Upload coverage to Codecov
        uses: codecov/codecov-action@v3
        with:
          file: ./coverage/lcov.info
```

### Test Quality Gates

```bash
# Pre-commit hooks (.husky/pre-commit)
#!/bin/sh
. "$(dirname "$0")/_/husky.sh"

# Run linting
npm run lint

# Run type checking
npm run type-check

# Run critical tests
npm run test:critical

# Check test coverage
npm run test:coverage -- --passWithNoTests --watchAll=false
```

---

## Test Metrics and Reporting

### Coverage Reports

```bash
# Generate detailed coverage report
npm run test:coverage

# View HTML coverage report
open coverage/lcov-report/index.html

# Generate coverage badge
npx coverage-badge-creator
```

### Test Performance Metrics

```javascript
// jest.config.js - Performance monitoring
module.exports = {
  // ... other config
  reporters: [
    'default',
    ['jest-junit', { outputName: 'test-results.xml' }],
    ['jest-html-reporter', {
      pageTitle: 'Absensio Test Report',
      outputPath: 'test-results/test-report.html',
      includeFailureMsg: true,
      includeSuiteFailure: true
    }]
  ],
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts'
  ],
  coverageReporters: ['text', 'lcov', 'html', 'json-summary']
}
```

---

## Troubleshooting Tests

### Common Issues and Solutions

**Test Timeouts:**
```javascript
// Increase timeout for slow tests
jest.setTimeout(30000)

// Or per test
test('slow operation', async () => {
  // Test code
}, 30000)
```

**Mock Issues:**
```javascript
// Clear mocks between tests
afterEach(() => {
  jest.clearAllMocks()
})

// Reset modules
afterEach(() => {
  jest.resetModules()
})
```

**Supabase Connection Issues:**
```javascript
// Mock Supabase in test environment
jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      getUser: jest.fn(() => Promise.resolve({ data: { user: null } }))
    },
    from: jest.fn(() => ({
      select: jest.fn(() => Promise.resolve({ data: [] }))
    }))
  })
}))
```

### Debug Mode

```bash
# Debug specific test
npm test -- --runInBand --detectOpenHandles --forceExit __tests__/unit/specific.test.ts

# Debug with Node inspector
node --inspect-brk node_modules/.bin/jest --runInBand

# Debug Playwright tests
npm run test:e2e -- --debug

# Headed mode for browser tests
npm run test:e2e -- --headed
```

---

## Best Practices

### Test Organization

1. **Follow AAA Pattern:** Arrange, Act, Assert
2. **One assertion per test** when possible
3. **Descriptive test names** that explain the scenario
4. **Group related tests** with describe blocks
5. **Use beforeEach/afterEach** for setup/cleanup

### Test Quality

1. **Test behavior, not implementation**
2. **Use data-testid attributes** for stable selectors
3. **Mock external dependencies** appropriately
4. **Write tests first** (TDD approach)
5. **Keep tests simple and focused**

### Performance

1. **Run tests in parallel** when possible
2. **Use test.concurrent** for independent tests
3. **Mock heavy operations** appropriately
4. **Clean up resources** after tests
5. **Optimize CI/CD pipeline** for speed

---

## Test Documentation

### Test Plans

Each feature should have a test plan covering:
- **Functionality testing**
- **Edge cases and error handling**
- **Performance requirements**
- **Security considerations**
- **Accessibility requirements**

### Test Reports

Automated test reports include:
- **Coverage metrics** by file and function
- **Performance benchmarks**
- **Accessibility audit results**
- **Security scan findings**
- **Cross-browser compatibility**

---

**Last Updated:** 2024 | **Test Suite Version:** 0.1.0 | **Coverage:** 70%+