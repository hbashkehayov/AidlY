/**
 * E2E Test Suite: Complete Leave Request User Journey
 * Coverage: Browser automation testing for critical user workflows
 */

import { test, expect, Page } from '@playwright/test'

// Test data
const testUsers = {
  employee: {
    email: 'employee@absensio-test.com',
    password: 'TestPassword123!',
    name: 'Test Employee'
  },
  manager: {
    email: 'manager@absensio-test.com',
    password: 'TestPassword123!',
    name: 'Test Manager'
  },
  admin: {
    email: 'admin@absensio-test.com',
    password: 'TestPassword123!',
    name: 'Test Admin'
  }
}

test.describe('Leave Request Management E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Setup test environment before each test
    await page.goto('/')
  })

  test.describe('Employee Leave Request Flow', () => {
    test('should complete full leave request submission', async ({ page }) => {
      // Step 1: Login as employee
      await loginAsUser(page, testUsers.employee)

      // Step 2: Navigate to dashboard
      await expect(page).toHaveURL('/dashboard')
      await expect(page.locator('h1')).toContainText('Dashboard')

      // Step 3: Check leave balance display
      const leaveBalance = page.locator('[data-testid="leave-balance"]')
      await expect(leaveBalance).toBeVisible()

      // Step 4: Navigate to leave request form
      await page.click('[data-testid="request-leave-btn"]')
      await expect(page).toHaveURL('/dashboard/requests')

      // Step 5: Fill out leave request form
      await page.selectOption('[data-testid="leave-type"]', 'paid')
      await page.fill('[data-testid="start-date"]', '2024-08-01')
      await page.fill('[data-testid="end-date"]', '2024-08-05')
      await page.fill('[data-testid="reason"]', 'Summer vacation with family')

      // Step 6: Submit the request
      await page.click('[data-testid="submit-request-btn"]')

      // Step 7: Verify success message
      await expect(page.locator('.toast-success')).toBeVisible()
      await expect(page.locator('.toast-success')).toContainText('Leave request submitted')

      // Step 8: Verify request appears in pending list
      const pendingRequest = page.locator('[data-testid="pending-requests"]')
      await expect(pendingRequest).toContainText('Summer vacation')
      await expect(pendingRequest).toContainText('Pending')
    })

    test('should handle sick leave with document upload', async ({ page }) => {
      await loginAsUser(page, testUsers.employee)
      await page.goto('/dashboard/requests')

      // Select sick leave type
      await page.selectOption('[data-testid="leave-type"]', 'sick')
      await page.fill('[data-testid="start-date"]', '2024-07-15')
      await page.fill('[data-testid="end-date"]', '2024-07-16')
      await page.fill('[data-testid="reason"]', 'Medical appointment')

      // Upload medical certificate
      const fileInput = page.locator('[data-testid="file-upload"]')
      await fileInput.setInputFiles({
        name: 'medical-cert.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('Mock PDF content')
      })

      // Verify file upload preview
      await expect(page.locator('[data-testid="uploaded-file"]')).toContainText('medical-cert.pdf')

      // Submit sick leave
      await page.click('[data-testid="submit-request-btn"]')

      // Sick leave should be auto-approved
      await expect(page.locator('.toast-success')).toContainText('approved automatically')
    })

    test('should validate form input and show appropriate errors', async ({ page }) => {
      await loginAsUser(page, testUsers.employee)
      await page.goto('/dashboard/requests')

      // Try to submit empty form
      await page.click('[data-testid="submit-request-btn"]')

      // Check validation errors
      await expect(page.locator('[data-testid="start-date-error"]')).toBeVisible()
      await expect(page.locator('[data-testid="end-date-error"]')).toBeVisible()
      await expect(page.locator('[data-testid="reason-error"]')).toBeVisible()

      // Test invalid date range (end before start)
      await page.fill('[data-testid="start-date"]', '2024-08-10')
      await page.fill('[data-testid="end-date"]', '2024-08-05')
      await page.click('[data-testid="submit-request-btn"]')

      await expect(page.locator('[data-testid="date-range-error"]')).toContainText('End date must be after start date')

      // Test insufficient leave balance
      await page.fill('[data-testid="start-date"]', '2024-08-01')
      await page.fill('[data-testid="end-date"]', '2024-12-31') // Too many days
      await page.fill('[data-testid="reason"]', 'Extended vacation')
      await page.click('[data-testid="submit-request-btn"]')

      await expect(page.locator('.toast-error')).toContainText('Insufficient leave balance')
    })
  })

  test.describe('Manager Approval Workflow', () => {
    test('should approve leave requests successfully', async ({ page }) => {
      await loginAsUser(page, testUsers.manager)

      // Navigate to approvals page
      await page.goto('/dashboard/approvals')
      await expect(page.locator('h1')).toContainText('Pending Approvals')

      // Find pending request
      const pendingRequest = page.locator('[data-testid="pending-request"]').first()
      await expect(pendingRequest).toBeVisible()

      // View request details
      await pendingRequest.click()
      await expect(page.locator('[data-testid="request-details"]')).toBeVisible()

      // Approve the request
      await page.click('[data-testid="approve-btn"]')

      // Confirm approval in modal
      await expect(page.locator('[data-testid="approval-modal"]')).toBeVisible()
      await page.click('[data-testid="confirm-approve-btn"]')

      // Verify success
      await expect(page.locator('.toast-success')).toContainText('Leave request approved')

      // Verify request is removed from pending list
      await expect(pendingRequest).not.toBeVisible()
    })

    test('should reject leave requests with reason', async ({ page }) => {
      await loginAsUser(page, testUsers.manager)
      await page.goto('/dashboard/approvals')

      const pendingRequest = page.locator('[data-testid="pending-request"]').first()
      await pendingRequest.click()

      // Reject the request
      await page.click('[data-testid="reject-btn"]')

      // Provide rejection reason
      await expect(page.locator('[data-testid="rejection-modal"]')).toBeVisible()
      await page.fill('[data-testid="rejection-reason"]', 'Team capacity constraints during project deadline')
      await page.click('[data-testid="confirm-reject-btn"]')

      // Verify success
      await expect(page.locator('.toast-success')).toContainText('Leave request rejected')
    })

    test('should handle bulk approval operations', async ({ page }) => {
      await loginAsUser(page, testUsers.manager)
      await page.goto('/dashboard/approvals')

      // Select multiple requests
      await page.check('[data-testid="select-request-1"]')
      await page.check('[data-testid="select-request-2"]')
      await page.check('[data-testid="select-request-3"]')

      // Verify bulk actions are enabled
      await expect(page.locator('[data-testid="bulk-actions"]')).toBeVisible()

      // Bulk approve
      await page.click('[data-testid="bulk-approve-btn"]')
      await page.click('[data-testid="confirm-bulk-approve"]')

      // Verify batch success
      await expect(page.locator('.toast-success')).toContainText('3 requests approved')
    })

    test('should enforce team-based permissions', async ({ page }) => {
      await loginAsUser(page, testUsers.manager)
      await page.goto('/dashboard/approvals')

      // Should only see requests from own team
      const teamFilter = page.locator('[data-testid="team-filter"]')
      await expect(teamFilter).toHaveValue('team-alpha') // Manager's team

      // Try to access other team's request (should fail)
      await page.goto('/dashboard/approvals/other-team-request-id')
      await expect(page.locator('.error-message')).toContainText('Access denied')
    })
  })

  test.describe('Admin Dashboard Functionality', () => {
    test('should display comprehensive system overview', async ({ page }) => {
      await loginAsUser(page, testUsers.admin)

      // Verify admin dashboard elements
      await expect(page.locator('[data-testid="total-users-metric"]')).toBeVisible()
      await expect(page.locator('[data-testid="pending-requests-metric"]')).toBeVisible()
      await expect(page.locator('[data-testid="approved-requests-metric"]')).toBeVisible()
      await expect(page.locator('[data-testid="leave-utilization-chart"]')).toBeVisible()

      // Check all team visibility
      const teamTabs = page.locator('[data-testid="team-tab"]')
      await expect(teamTabs).toHaveCount.greaterThan(1)
    })

    test('should manage user accounts', async ({ page }) => {
      await loginAsUser(page, testUsers.admin)
      await page.goto('/dashboard/users')

      // Create new user
      await page.click('[data-testid="add-user-btn"]')
      await page.fill('[data-testid="user-email"]', 'newuser@absensio-test.com')
      await page.fill('[data-testid="user-name"]', 'New Test User')
      await page.selectOption('[data-testid="user-role"]', 'employee')
      await page.selectOption('[data-testid="user-team"]', 'team-alpha')
      await page.click('[data-testid="save-user-btn"]')

      // Verify user creation
      await expect(page.locator('.toast-success')).toContainText('User created successfully')
      await expect(page.locator('[data-testid="user-list"]')).toContainText('newuser@absensio-test.com')
    })

    test('should generate comprehensive reports', async ({ page }) => {
      await loginAsUser(page, testUsers.admin)
      await page.goto('/dashboard/reports')

      // Generate leave utilization report
      await page.selectOption('[data-testid="report-type"]', 'leave-utilization')
      await page.fill('[data-testid="start-date"]', '2024-01-01')
      await page.fill('[data-testid="end-date"]', '2024-12-31')
      await page.click('[data-testid="generate-report-btn"]')

      // Verify report generation
      await expect(page.locator('[data-testid="report-results"]')).toBeVisible()

      // Export options
      await expect(page.locator('[data-testid="export-pdf-btn"]')).toBeVisible()
      await expect(page.locator('[data-testid="export-excel-btn"]')).toBeVisible()
    })
  })

  test.describe('Calendar Integration', () => {
    test('should display team calendar with leave periods', async ({ page }) => {
      await loginAsUser(page, testUsers.manager)
      await page.goto('/dashboard/calendar')

      // Verify calendar is loaded
      await expect(page.locator('[data-testid="calendar-container"]')).toBeVisible()

      // Check for leave entries
      const leaveEntry = page.locator('[data-testid="leave-entry"]').first()
      await expect(leaveEntry).toBeVisible()

      // Click on leave entry for details
      await leaveEntry.click()
      await expect(page.locator('[data-testid="leave-details-popup"]')).toBeVisible()

      // Verify conflict detection
      await page.click('[data-testid="check-conflicts-btn"]')
      await expect(page.locator('[data-testid="conflict-analysis"]')).toBeVisible()
    })

    test('should allow calendar view filtering', async ({ page }) => {
      await loginAsUser(page, testUsers.manager)
      await page.goto('/dashboard/calendar')

      // Filter by team
      await page.selectOption('[data-testid="team-filter"]', 'team-alpha')
      await page.waitForLoadState('networkidle')

      // Filter by leave type
      await page.check('[data-testid="filter-paid-leave"]')
      await page.uncheck('[data-testid="filter-sick-leave"]')

      // Verify filtering worked
      await expect(page.locator('[data-testid="paid-leave-entry"]')).toBeVisible()
      await expect(page.locator('[data-testid="sick-leave-entry"]')).not.toBeVisible()
    })
  })

  test.describe('Responsive Design and Accessibility', () => {
    test('should work correctly on mobile devices', async ({ page }) => {
      // Set mobile viewport
      await page.setViewportSize({ width: 375, height: 667 })

      await loginAsUser(page, testUsers.employee)

      // Verify mobile navigation
      await expect(page.locator('[data-testid="mobile-menu-btn"]')).toBeVisible()
      await page.click('[data-testid="mobile-menu-btn"]')
      await expect(page.locator('[data-testid="mobile-nav-menu"]')).toBeVisible()

      // Test mobile form interaction
      await page.goto('/dashboard/requests')
      await page.fill('[data-testid="start-date"]', '2024-08-01')

      // Verify touch-friendly interfaces
      const submitBtn = page.locator('[data-testid="submit-request-btn"]')
      const boundingBox = await submitBtn.boundingBox()
      expect(boundingBox?.height).toBeGreaterThan(44) // Touch target size
    })

    test('should meet accessibility standards', async ({ page }) => {
      await loginAsUser(page, testUsers.employee)

      // Check for proper heading hierarchy
      const headings = page.locator('h1, h2, h3, h4, h5, h6')
      await expect(headings.first()).toHaveAccessibleName()

      // Check form labels
      await page.goto('/dashboard/requests')
      const startDateInput = page.locator('[data-testid="start-date"]')
      await expect(startDateInput).toHaveAccessibleName()

      // Check keyboard navigation
      await page.keyboard.press('Tab')
      await expect(page.locator(':focus')).toBeVisible()

      // Check color contrast (basic test)
      const primaryButton = page.locator('[data-testid="submit-request-btn"]')
      const backgroundColor = await primaryButton.evaluate(el =>
        getComputedStyle(el).backgroundColor
      )
      expect(backgroundColor).not.toBe('rgb(255, 255, 255)') // Not white on white
    })
  })

  test.describe('Error Handling and Edge Cases', () => {
    test('should handle network failures gracefully', async ({ page }) => {
      await loginAsUser(page, testUsers.employee)

      // Simulate network failure
      await page.route('**/api/leave-requests', route => route.abort())

      await page.goto('/dashboard/requests')
      await page.fill('[data-testid="start-date"]', '2024-08-01')
      await page.fill('[data-testid="end-date"]', '2024-08-05')
      await page.fill('[data-testid="reason"]', 'Test request')
      await page.click('[data-testid="submit-request-btn"]')

      // Verify error handling
      await expect(page.locator('.toast-error')).toContainText('Network error')
      await expect(page.locator('[data-testid="retry-btn"]')).toBeVisible()
    })

    test('should handle session expiration', async ({ page }) => {
      await loginAsUser(page, testUsers.employee)

      // Simulate session expiration
      await page.context().clearCookies()

      // Try to access protected page
      await page.goto('/dashboard/requests')

      // Should redirect to login
      await expect(page).toHaveURL('/auth')
      await expect(page.locator('.session-expired-message')).toBeVisible()
    })

    test('should handle concurrent user actions', async ({ browser }) => {
      // Create two browser contexts for concurrent testing
      const context1 = await browser.newContext()
      const context2 = await browser.newContext()

      const page1 = await context1.newPage()
      const page2 = await context2.newPage()

      // Both managers try to approve the same request
      await loginAsUser(page1, testUsers.manager)
      await loginAsUser(page2, testUsers.admin)

      await page1.goto('/dashboard/approvals')
      await page2.goto('/dashboard/approvals')

      // First approval should succeed
      await page1.click('[data-testid="approve-btn"]')
      await page1.click('[data-testid="confirm-approve-btn"]')

      // Second approval should fail gracefully
      await page2.click('[data-testid="approve-btn"]')
      await expect(page2.locator('.toast-error')).toContainText('already been processed')

      await context1.close()
      await context2.close()
    })
  })
})

// Helper functions
async function loginAsUser(page: Page, user: typeof testUsers.employee) {
  await page.goto('/auth')
  await page.fill('[data-testid="email-input"]', user.email)
  await page.fill('[data-testid="password-input"]', user.password)
  await page.click('[data-testid="login-btn"]')

  // Wait for navigation to dashboard
  await page.waitForURL('/dashboard')
  await expect(page.locator('[data-testid="user-name"]')).toContainText(user.name)
}