import { test, expect, Page } from '@playwright/test'
import { format, addDays } from 'date-fns'

// Test data and helpers
const TEST_USERS = {
  employee: {
    email: 'employee@test.com',
    password: 'Test123!',
    name: 'John Employee'
  },
  manager: {
    email: 'manager@test.com',
    password: 'Manager123!',
    name: 'Sarah Manager'
  },
  admin: {
    email: 'admin@test.com',
    password: 'Admin123!',
    name: 'Admin User'
  }
}

async function login(page: Page, user: typeof TEST_USERS.employee) {
  await page.goto('/auth')
  await page.fill('input[name="email"]', user.email)
  await page.fill('input[name="password"]', user.password)
  await page.click('button[type="submit"]')
  await page.waitForURL('/dashboard')
}

async function logout(page: Page) {
  await page.click('button[aria-label="User menu"]')
  await page.click('text=Logout')
  await page.waitForURL('/auth')
}

test.describe('Complete User Journey - Leave Management System', () => {
  test.beforeEach(async ({ page }) => {
    // Set viewport for consistent testing
    await page.setViewportSize({ width: 1280, height: 720 })
  })

  test('Employee creates and tracks leave request', async ({ page }) => {
    // Login as employee
    await login(page, TEST_USERS.employee)

    // Verify dashboard loads
    await expect(page.locator('h1')).toContainText('Dashboard')
    await expect(page.locator('[data-testid="leave-balance-card"]')).toBeVisible()

    // Check current leave balance
    const annualLeaveBalance = await page.locator('[data-testid="annual-leave-balance"]').textContent()
    expect(annualLeaveBalance).toMatch(/\d+ days remaining/)

    // Navigate to leave requests
    await page.click('nav >> text=My Requests')
    await expect(page).toHaveURL('/dashboard/requests')

    // Click new request button
    await page.click('button:has-text("New Request")')
    await expect(page.locator('h2')).toContainText('Create Leave Request')

    // Fill out leave request form
    const startDate = format(addDays(new Date(), 14), 'yyyy-MM-dd')
    const endDate = format(addDays(new Date(), 18), 'yyyy-MM-dd')

    await page.selectOption('select[name="leaveType"]', 'annual_leave')
    await page.fill('input[name="startDate"]', startDate)
    await page.fill('input[name="endDate"]', endDate)
    await page.fill('textarea[name="reason"]', 'Family vacation to Hawaii')

    // Verify working days calculation
    await expect(page.locator('[data-testid="working-days"]')).toContainText('5 working days')

    // Submit request
    await page.click('button[type="submit"]:has-text("Submit Request")')

    // Verify success message
    await expect(page.locator('[role="alert"]')).toContainText('Leave request submitted successfully')

    // Verify request appears in list
    await page.waitForSelector('[data-testid="leave-request-row"]')
    const requestRow = page.locator('[data-testid="leave-request-row"]').last()
    await expect(requestRow).toContainText('Family vacation to Hawaii')
    await expect(requestRow).toContainText('Pending')

    // View request details
    await requestRow.click()
    await expect(page.locator('[data-testid="request-status"]')).toContainText('Pending')
    await expect(page.locator('[data-testid="request-dates"]')).toContainText(startDate)

    // Check calendar view
    await page.click('nav >> text=Calendar')
    await expect(page).toHaveURL('/dashboard/calendar')

    // Navigate to the month of the request
    const requestMonth = format(new Date(startDate), 'MMMM yyyy')
    await page.click(`button[aria-label="Go to ${requestMonth}"]`)

    // Verify request appears on calendar
    const calendarDay = page.locator(`[data-date="${startDate}"]`)
    await expect(calendarDay).toHaveClass(/has-leave-request/)
    await calendarDay.hover()
    await expect(page.locator('[role="tooltip"]')).toContainText('Annual Leave - Pending')
  })

  test('Manager approves team member leave request', async ({ page }) => {
    // First, create a request as employee
    await login(page, TEST_USERS.employee)
    await page.goto('/dashboard/requests/new')

    const startDate = format(addDays(new Date(), 7), 'yyyy-MM-dd')
    const endDate = format(addDays(new Date(), 9), 'yyyy-MM-dd')

    await page.selectOption('select[name="leaveType"]', 'annual_leave')
    await page.fill('input[name="startDate"]', startDate)
    await page.fill('input[name="endDate"]', endDate)
    await page.fill('textarea[name="reason"]', 'Personal matters')
    await page.click('button[type="submit"]')

    await logout(page)

    // Login as manager
    await login(page, TEST_USERS.manager)

    // Navigate to approvals
    await page.click('nav >> text=Approvals')
    await expect(page).toHaveURL('/dashboard/approvals')

    // Find pending request
    const pendingRequest = page.locator('[data-testid="pending-request"]').filter({
      hasText: 'John Employee'
    })
    await expect(pendingRequest).toBeVisible()
    await expect(pendingRequest).toContainText('Personal matters')
    await expect(pendingRequest).toContainText('3 days')

    // Check team coverage before approving
    await pendingRequest.locator('button:has-text("Check Coverage")').click()
    await expect(page.locator('[data-testid="coverage-modal"]')).toBeVisible()
    await expect(page.locator('[data-testid="team-availability"]')).toContainText('available')

    await page.click('button:has-text("Close")')

    // Approve request with comment
    await pendingRequest.locator('button:has-text("Approve")').click()
    await expect(page.locator('[role="dialog"]')).toContainText('Approve Leave Request')

    await page.fill('textarea[name="comment"]', 'Approved. Have a great time off!')
    await page.click('button:has-text("Confirm Approval")')

    // Verify success message
    await expect(page.locator('[role="alert"]')).toContainText('Leave request approved successfully')

    // Verify request removed from pending list
    await expect(pendingRequest).not.toBeVisible()

    // Check approved requests tab
    await page.click('[role="tab"]:has-text("Approved")')
    const approvedRequest = page.locator('[data-testid="approved-request"]').filter({
      hasText: 'John Employee'
    })
    await expect(approvedRequest).toBeVisible()
    await expect(approvedRequest).toContainText('Approved')
  })

  test('Complete leave lifecycle with notifications', async ({ page, context }) => {
    // Enable notifications for testing
    await context.grantPermissions(['notifications'])

    // Employee submits request
    await login(page, TEST_USERS.employee)
    await page.goto('/dashboard/requests/new')

    const startDate = format(addDays(new Date(), 21), 'yyyy-MM-dd')
    const endDate = format(addDays(new Date(), 25), 'yyyy-MM-dd')

    await page.selectOption('select[name="leaveType"]', 'annual_leave')
    await page.fill('input[name="startDate"]', startDate)
    await page.fill('input[name="endDate"]', endDate)
    await page.fill('textarea[name="reason"]', 'Annual family reunion')
    await page.click('button[type="submit"]')

    const requestId = await page.locator('[data-testid="request-id"]').last().textContent()

    await logout(page)

    // Manager reviews and approves
    await login(page, TEST_USERS.manager)
    await page.goto('/dashboard/approvals')

    const request = page.locator(`[data-request-id="${requestId}"]`)
    await request.locator('button:has-text("Approve")').click()
    await page.click('button:has-text("Confirm Approval")')

    await logout(page)

    // Employee checks approved request
    await login(page, TEST_USERS.employee)
    await page.goto('/dashboard/requests')

    const approvedRequest = page.locator(`[data-request-id="${requestId}"]`)
    await expect(approvedRequest).toContainText('Approved')

    // Check notification badge
    await expect(page.locator('[data-testid="notification-badge"]')).toContainText('1')

    // Open notifications
    await page.click('button[aria-label="Notifications"]')
    await expect(page.locator('[data-testid="notification-item"]')).toContainText('Your leave request has been approved')

    // Mark as read
    await page.click('[data-testid="mark-all-read"]')
    await expect(page.locator('[data-testid="notification-badge"]')).not.toBeVisible()
  })

  test('Admin manages system settings and generates reports', async ({ page }) => {
    await login(page, TEST_USERS.admin)

    // Navigate to admin dashboard
    await expect(page.locator('h1')).toContainText('Admin Dashboard')

    // Check system statistics
    await expect(page.locator('[data-testid="total-employees"]')).toBeVisible()
    await expect(page.locator('[data-testid="pending-requests"]')).toBeVisible()
    await expect(page.locator('[data-testid="employees-on-leave"]')).toBeVisible()

    // Navigate to user management
    await page.click('nav >> text=Users')
    await expect(page).toHaveURL('/dashboard/users')

    // Search for a user
    await page.fill('input[placeholder="Search users..."]', 'John')
    await page.waitForTimeout(500) // Debounce delay

    const userRow = page.locator('[data-testid="user-row"]').filter({ hasText: 'John Employee' })
    await expect(userRow).toBeVisible()

    // Edit user leave balance
    await userRow.locator('button:has-text("Edit")').click()
    await expect(page.locator('[role="dialog"]')).toContainText('Edit Leave Balance')

    await page.fill('input[name="annualLeave"]', '25')
    await page.fill('textarea[name="adjustmentReason"]', 'Annual adjustment for long service')
    await page.click('button:has-text("Save Changes")')

    await expect(page.locator('[role="alert"]')).toContainText('Leave balance updated successfully')

    // Navigate to reports
    await page.click('nav >> text=Reports')
    await expect(page).toHaveURL('/dashboard/reports')

    // Generate monthly report
    await page.selectOption('select[name="reportType"]', 'monthly_summary')
    await page.fill('input[name="startDate"]', format(new Date(), 'yyyy-MM-01'))
    await page.fill('input[name="endDate"]', format(new Date(), 'yyyy-MM-dd'))
    await page.click('button:has-text("Generate Report")')

    // Wait for report generation
    await expect(page.locator('[data-testid="report-status"]')).toContainText('Generating...')
    await page.waitForSelector('[data-testid="download-report"]', { timeout: 10000 })

    // Download report
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('[data-testid="download-report"]')
    ])

    expect(download.suggestedFilename()).toMatch(/leave_report.*\.pdf/)
  })

  test('Mobile responsive user journey', async ({ page, browserName }) => {
    // Skip for webkit as it has different mobile behavior
    test.skip(browserName === 'webkit', 'Mobile test skipped for webkit')

    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 })

    await login(page, TEST_USERS.employee)

    // Check mobile menu
    await expect(page.locator('[data-testid="mobile-menu-button"]')).toBeVisible()

    // Open mobile menu
    await page.click('[data-testid="mobile-menu-button"]')
    await expect(page.locator('[data-testid="mobile-nav"]')).toBeVisible()

    // Navigate to requests
    await page.click('[data-testid="mobile-nav"] >> text=My Requests')
    await expect(page).toHaveURL('/dashboard/requests')

    // Check responsive table
    await expect(page.locator('[data-testid="mobile-request-card"]')).toBeVisible()

    // Create new request on mobile
    await page.click('button:has-text("New Request")')

    // Check form is mobile optimized
    await expect(page.locator('form')).toHaveCSS('max-width', '100%')

    // Fill form on mobile
    await page.selectOption('select[name="leaveType"]', 'sick_leave')
    await page.fill('input[name="startDate"]', format(new Date(), 'yyyy-MM-dd'))
    await page.fill('input[name="endDate"]', format(new Date(), 'yyyy-MM-dd'))
    await page.fill('textarea[name="reason"]', 'Medical appointment')

    // Upload file on mobile
    await page.setInputFiles('input[type="file"]', './test-fixtures/medical-cert.pdf')

    // Submit
    await page.click('button[type="submit"]')

    // Verify success on mobile
    await expect(page.locator('[role="alert"]')).toBeVisible()
  })

  test('Accessibility navigation with keyboard only', async ({ page }) => {
    await login(page, TEST_USERS.employee)

    // Navigate using Tab key
    await page.keyboard.press('Tab') // Skip to main content
    await page.keyboard.press('Enter')

    // Navigate through dashboard using keyboard
    await page.keyboard.press('Tab') // Focus on first card
    await expect(page.locator(':focus')).toHaveAttribute('role', 'article')

    // Navigate to menu using keyboard
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab')
    }

    // Open dropdown with keyboard
    await page.keyboard.press('Enter')
    await expect(page.locator('[role="menu"]')).toBeVisible()

    // Navigate menu items with arrow keys
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')

    // Form navigation with keyboard
    await page.goto('/dashboard/requests/new')

    await page.keyboard.press('Tab') // Focus first form field
    await page.keyboard.press('Space') // Open select
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter') // Select option

    await page.keyboard.press('Tab') // Next field
    await page.keyboard.type(format(addDays(new Date(), 7), 'yyyy-MM-dd'))

    await page.keyboard.press('Tab') // Next field
    await page.keyboard.type(format(addDays(new Date(), 8), 'yyyy-MM-dd'))

    await page.keyboard.press('Tab') // Reason field
    await page.keyboard.type('Keyboard only test')

    // Submit with keyboard
    await page.keyboard.press('Tab') // Focus submit button
    await page.keyboard.press('Enter')

    await expect(page.locator('[role="alert"]')).toContainText('submitted successfully')
  })

  test('Error handling and recovery', async ({ page }) => {
    await login(page, TEST_USERS.employee)

    // Test form validation errors
    await page.goto('/dashboard/requests/new')
    await page.click('button[type="submit"]')

    // Check validation messages
    await expect(page.locator('[role="alert"]')).toContainText('Please fill all required fields')
    await expect(page.locator('[data-testid="field-error-leaveType"]')).toBeVisible()
    await expect(page.locator('[data-testid="field-error-startDate"]')).toBeVisible()

    // Test date validation
    await page.selectOption('select[name="leaveType"]', 'annual_leave')
    await page.fill('input[name="startDate"]', '2020-01-01') // Past date
    await page.fill('input[name="endDate"]', '2020-01-02')
    await page.fill('textarea[name="reason"]', 'Test')
    await page.click('button[type="submit"]')

    await expect(page.locator('[role="alert"]')).toContainText('Start date cannot be in the past')

    // Test end date before start date
    const futureDate = format(addDays(new Date(), 10), 'yyyy-MM-dd')
    const earlierDate = format(addDays(new Date(), 5), 'yyyy-MM-dd')

    await page.fill('input[name="startDate"]', futureDate)
    await page.fill('input[name="endDate"]', earlierDate)
    await page.click('button[type="submit"]')

    await expect(page.locator('[role="alert"]')).toContainText('End date must be after start date')

    // Test network error handling (simulate offline)
    await page.route('**/api/leave-requests', route => route.abort())

    await page.fill('input[name="startDate"]', format(addDays(new Date(), 10), 'yyyy-MM-dd'))
    await page.fill('input[name="endDate"]', format(addDays(new Date(), 12), 'yyyy-MM-dd'))
    await page.click('button[type="submit"]')

    await expect(page.locator('[role="alert"]')).toContainText('Failed to submit request. Please try again.')

    // Test recovery - retry button
    await expect(page.locator('button:has-text("Retry")')).toBeVisible()

    // Restore network
    await page.unroute('**/api/leave-requests')
    await page.click('button:has-text("Retry")')

    await expect(page.locator('[role="alert"]')).toContainText('Leave request submitted successfully')
  })

  test('Performance - Large data handling', async ({ page }) => {
    await login(page, TEST_USERS.manager)

    // Navigate to page with large dataset
    await page.goto('/dashboard/reports')

    // Load large employee list
    await page.selectOption('select[name="reportType"]', 'all_employees')
    await page.click('button:has-text("Load All Employees")')

    // Verify virtual scrolling is active
    await expect(page.locator('[data-testid="virtual-list"]')).toBeVisible()

    // Measure performance
    const startTime = Date.now()

    // Scroll through large list
    for (let i = 0; i < 10; i++) {
      await page.mouse.wheel(0, 500)
      await page.waitForTimeout(100)
    }

    const endTime = Date.now()
    const scrollTime = endTime - startTime

    // Performance should be acceptable
    expect(scrollTime).toBeLessThan(3000)

    // Search in large dataset
    await page.fill('input[placeholder="Search employees..."]', 'John')

    // Search should be fast
    await expect(page.locator('[data-testid="search-results"]')).toBeVisible({ timeout: 1000 })
    await expect(page.locator('[data-testid="result-count"]')).toContainText(/\d+ results found/)
  })

  test('Cross-browser compatibility check', async ({ page, browserName }) => {
    await login(page, TEST_USERS.employee)

    // Browser-specific checks
    if (browserName === 'chromium') {
      // Check Chrome-specific features
      await expect(page.locator('[data-testid="date-picker"]')).toHaveAttribute('type', 'date')
    } else if (browserName === 'firefox') {
      // Check Firefox-specific handling
      await expect(page.locator('[data-testid="date-picker"]')).toBeVisible()
    } else if (browserName === 'webkit') {
      // Check Safari-specific features
      await expect(page.locator('[data-testid="date-picker"]')).toBeVisible()
    }

    // Common functionality across all browsers
    await page.goto('/dashboard/calendar')
    await expect(page.locator('[data-testid="calendar-view"]')).toBeVisible()

    // Drag and drop (if supported)
    if (browserName !== 'webkit') {
      const draggable = page.locator('[data-testid="draggable-event"]').first()
      const dropTarget = page.locator('[data-date="2024-03-15"]')

      await draggable.dragTo(dropTarget)
      await expect(page.locator('[role="alert"]')).toContainText('Event moved successfully')
    }
  })
})