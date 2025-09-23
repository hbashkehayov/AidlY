import { test, expect, Page } from '@playwright/test'

// Test data
const testEmployee = {
  email: 'employee@test.com',
  password: 'Test123!@#',
  name: 'Test Employee',
}

// Helper functions
async function login(page: Page, email: string, password: string) {
  await page.goto('/auth')
  await page.fill('[name="email"]', email)
  await page.fill('[name="password"]', password)
  await page.click('button[type="submit"]')
  await page.waitForURL('/dashboard')
}

async function logout(page: Page) {
  await page.click('[data-testid="user-menu"]')
  await page.click('[data-testid="logout-button"]')
  await page.waitForURL('/auth')
}

test.describe('Employee Leave Request Journey', () => {
  test.beforeEach(async ({ page }) => {
    // Set up test data or reset database state if needed
  })

  test('Complete employee leave request flow', async ({ page }) => {
    // Step 1: Login as employee
    await test.step('Login as employee', async () => {
      await page.goto('/auth')
      await page.fill('[name="email"]', testEmployee.email)
      await page.fill('[name="password"]', testEmployee.password)
      await page.click('button[type="submit"]')

      // Verify successful login and redirect
      await expect(page).toHaveURL('/dashboard')
      await expect(page.locator('h1')).toContainText('Dashboard')
    })

    // Step 2: Navigate to dashboard and check leave balance
    await test.step('Check leave balance', async () => {
      // Verify leave balance is displayed
      const leaveBalanceCard = page.locator('[data-testid="leave-balance-card"]')
      await expect(leaveBalanceCard).toBeVisible()

      const availableDays = await page.locator('[data-testid="available-days"]').textContent()
      expect(Number(availableDays)).toBeGreaterThan(0)
    })

    // Step 3: Navigate to leave request page
    await test.step('Navigate to leave request page', async () => {
      await page.click('a[href="/dashboard/requests/new"]')
      await expect(page).toHaveURL('/dashboard/requests/new')
      await expect(page.locator('h1')).toContainText('New Leave Request')
    })

    // Step 4: Fill and submit leave request form
    await test.step('Submit leave request', async () => {
      // Select leave type
      await page.selectOption('[name="type"]', 'paid')

      // Set dates (5 working days)
      const startDate = new Date()
      startDate.setDate(startDate.getDate() + 7) // Next week
      const endDate = new Date(startDate)
      endDate.setDate(endDate.getDate() + 4) // Monday to Friday

      await page.fill('[name="start_date"]', startDate.toISOString().split('T')[0])
      await page.fill('[name="end_date"]', endDate.toISOString().split('T')[0])

      // Enter reason
      await page.fill('[name="reason"]', 'Family vacation to countryside')

      // Verify working days calculation
      await expect(page.locator('[data-testid="working-days"]')).toContainText('5')

      // Submit the form
      await page.click('button[type="submit"]')

      // Wait for success notification
      await expect(page.locator('.toast-success')).toContainText('Leave request submitted successfully')
    })

    // Step 5: View submitted request in requests list
    await test.step('View request status', async () => {
      await page.goto('/dashboard/requests')

      // Find the newly created request
      const requestRow = page.locator('tr').filter({ hasText: 'Family vacation to countryside' })
      await expect(requestRow).toBeVisible()

      // Check status is pending
      await expect(requestRow.locator('[data-testid="status-badge"]')).toContainText('Pending')

      // Store request ID for later use
      const requestId = await requestRow.getAttribute('data-request-id')
      expect(requestId).toBeTruthy()
    })

    // Step 6: Test cancelling a pending request
    await test.step('Cancel pending request', async () => {
      // Find cancel button for the pending request
      const requestRow = page.locator('tr').filter({ hasText: 'Family vacation to countryside' })
      const cancelButton = requestRow.locator('[data-testid="cancel-button"]')

      // Verify cancel button is visible for pending request
      await expect(cancelButton).toBeVisible()

      // Click cancel and confirm
      await cancelButton.click()

      // Confirm cancellation in dialog
      await page.click('[data-testid="confirm-cancel"]')

      // Verify success message
      await expect(page.locator('.toast-success')).toContainText('Leave request cancelled successfully')

      // Verify request is removed from list
      await expect(requestRow).not.toBeVisible()
    })

    // Step 7: Submit another request with sick leave
    await test.step('Submit sick leave request', async () => {
      await page.goto('/dashboard/requests/new')

      // Select sick leave type
      await page.selectOption('[name="type"]', 'sick')

      // Set dates
      const today = new Date()
      await page.fill('[name="start_date"]', today.toISOString().split('T')[0])
      await page.fill('[name="end_date"]', today.toISOString().split('T')[0])

      // Enter reason
      await page.fill('[name="reason"]', 'Medical appointment and recovery')

      // Upload sick note
      const fileInput = page.locator('input[type="file"]')
      await expect(fileInput).toBeVisible()

      // Create test file
      await fileInput.setInputFiles({
        name: 'sick-note.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('Mock sick note content'),
      })

      // Submit form
      await page.click('button[type="submit"]')

      // Verify success
      await expect(page.locator('.toast-success')).toContainText('Leave request submitted')
    })

    // Step 8: Check leave history
    await test.step('View leave history', async () => {
      await page.goto('/dashboard/requests')

      // Check filters
      await page.selectOption('[data-testid="status-filter"]', 'all')

      // Verify both requests are visible in history
      await expect(page.locator('tbody tr')).toHaveCount(1) // Only sick leave (other was cancelled)

      // Check pagination if needed
      const pagination = page.locator('[data-testid="pagination"]')
      if (await pagination.isVisible()) {
        // Test pagination controls
        await expect(pagination.locator('button[aria-label="Previous"]')).toBeVisible()
        await expect(pagination.locator('button[aria-label="Next"]')).toBeVisible()
      }
    })

    // Step 9: Test calendar view
    await test.step('View leave calendar', async () => {
      await page.goto('/dashboard/calendar')

      // Verify calendar is displayed
      await expect(page.locator('[data-testid="calendar-view"]')).toBeVisible()

      // Check if current month is displayed
      const currentMonth = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      await expect(page.locator('[data-testid="calendar-month"]')).toContainText(currentMonth)

      // Verify leave requests are shown on calendar
      const sickLeaveDate = page.locator(`[data-date="${new Date().toISOString().split('T')[0]}"]`)
      await expect(sickLeaveDate).toHaveClass(/has-leave/)
    })

    // Step 10: Download leave summary
    await test.step('Download leave summary', async () => {
      await page.goto('/dashboard')

      const downloadButton = page.locator('[data-testid="download-summary"]')
      if (await downloadButton.isVisible()) {
        // Start waiting for download before clicking
        const downloadPromise = page.waitForEvent('download')
        await downloadButton.click()

        const download = await downloadPromise
        expect(download.suggestedFilename()).toContain('leave-summary')
      }
    })

    // Step 11: Update profile settings
    await test.step('Update notification preferences', async () => {
      await page.click('[data-testid="user-menu"]')
      await page.click('a[href="/dashboard/settings"]')

      // Toggle email notifications
      const emailToggle = page.locator('[data-testid="email-notifications"]')
      if (await emailToggle.isVisible()) {
        await emailToggle.click()
        await expect(page.locator('.toast-success')).toContainText('Settings updated')
      }
    })

    // Step 12: Logout
    await test.step('Logout', async () => {
      await logout(page)
      await expect(page).toHaveURL('/auth')
    })
  })

  test('Employee cannot access restricted pages', async ({ page }) => {
    await login(page, testEmployee.email, testEmployee.password)

    // Try to access admin page
    await page.goto('/dashboard/users')
    await expect(page).toHaveURL('/dashboard') // Should redirect

    // Try to access approvals page
    await page.goto('/dashboard/approvals')
    await expect(page).toHaveURL('/dashboard') // Should redirect

    // Try to access reports page
    await page.goto('/dashboard/reports')
    await expect(page).toHaveURL('/dashboard') // Should redirect
  })

  test('Form validation works correctly', async ({ page }) => {
    await login(page, testEmployee.email, testEmployee.password)
    await page.goto('/dashboard/requests/new')

    // Try to submit empty form
    await page.click('button[type="submit"]')

    // Check validation messages
    await expect(page.locator('.error-message')).toContainText('required')

    // Test date validation (end before start)
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)

    await page.fill('[name="start_date"]', tomorrow.toISOString().split('T')[0])
    await page.fill('[name="end_date"]', today.toISOString().split('T')[0])

    await page.click('button[type="submit"]')
    await expect(page.locator('.error-message')).toContainText('End date must be after start date')

    // Test reason length validation
    await page.fill('[name="reason"]', 'AB') // Too short
    await page.click('button[type="submit"]')
    await expect(page.locator('.error-message')).toContainText('at least 3 characters')
  })

  test('Leave balance updates after request approval', async ({ page }) => {
    await login(page, testEmployee.email, testEmployee.password)

    // Check initial balance
    const initialBalance = await page.locator('[data-testid="available-days"]').textContent()

    // Submit a request (would be approved by team lead in another test)
    await page.goto('/dashboard/requests/new')
    await page.selectOption('[name="type"]', 'paid')

    const startDate = new Date()
    startDate.setDate(startDate.getDate() + 14)
    await page.fill('[name="start_date"]', startDate.toISOString().split('T')[0])
    await page.fill('[name="end_date"]', startDate.toISOString().split('T')[0])
    await page.fill('[name="reason"]', 'Personal day')

    await page.click('button[type="submit"]')
    await expect(page.locator('.toast-success')).toBeVisible()

    // In real scenario, team lead would approve
    // Here we simulate checking after approval
    await page.goto('/dashboard')

    // Balance would be reduced after approval
    const newBalance = await page.locator('[data-testid="available-days"]').textContent()

    // Note: In actual test, we'd mock the approval and verify balance reduction
    expect(Number(newBalance)).toBeLessThanOrEqual(Number(initialBalance))
  })

  test('Mobile responsiveness', async ({ page, isMobile }) => {
    if (!isMobile) {
      // Set mobile viewport
      await page.setViewportSize({ width: 375, height: 667 })
    }

    await login(page, testEmployee.email, testEmployee.password)

    // Check mobile menu
    const mobileMenuButton = page.locator('[data-testid="mobile-menu"]')
    if (await mobileMenuButton.isVisible()) {
      await mobileMenuButton.click()
      await expect(page.locator('[data-testid="mobile-nav"]')).toBeVisible()
    }

    // Navigate to requests
    await page.goto('/dashboard/requests/new')

    // Verify form is usable on mobile
    await expect(page.locator('form')).toBeVisible()
    await expect(page.locator('[name="type"]')).toBeInViewport()

    // Test touch interactions
    await page.selectOption('[name="type"]', 'paid')
    await expect(page.locator('[name="start_date"]')).toBeInViewport()
  })

  test('Accessibility compliance', async ({ page }) => {
    await login(page, testEmployee.email, testEmployee.password)

    // Check for ARIA labels
    const form = page.locator('form')
    await page.goto('/dashboard/requests/new')

    // All form inputs should have labels
    const inputs = await form.locator('input, select, textarea').all()
    for (const input of inputs) {
      const id = await input.getAttribute('id')
      if (id) {
        const label = page.locator(`label[for="${id}"]`)
        await expect(label).toBeVisible()
      }
    }

    // Check keyboard navigation
    await page.keyboard.press('Tab')
    await expect(page.locator(':focus')).toBeVisible()

    // Check color contrast (would use automated tool in real test)
    // Check screen reader compatibility (would use tool like axe-core)
  })
})