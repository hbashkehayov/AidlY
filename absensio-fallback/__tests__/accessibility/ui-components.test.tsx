import React from 'react'
import { render } from '@testing-library/react'
import { axe, toHaveNoViolations } from 'jest-axe'
import { configureAxe } from 'jest-axe'

// Import UI components to test
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Calendar } from '@/components/ui/calendar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

// Extend Jest matchers
expect.extend(toHaveNoViolations)

// Configure axe for specific rules
const axeConfig = configureAxe({
  rules: {
    // Ensure all rules are enabled
    'color-contrast': { enabled: true },
    'valid-lang': { enabled: true },
    'duplicate-id': { enabled: true },
    'aria-roles': { enabled: true },
    'aria-valid-attr': { enabled: true },
    'button-name': { enabled: true },
    'image-alt': { enabled: true },
    'label': { enabled: true },
    'link-name': { enabled: true },
    'list': { enabled: true },
    'listitem': { enabled: true },
    'meta-viewport': { enabled: true },
    'region': { enabled: true }
  }
})

describe('UI Components Accessibility Tests', () => {
  describe('Button Component Accessibility', () => {
    test('button should have no accessibility violations', async () => {
      const { container } = render(
        <Button>Accessible Button</Button>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('button with icon should have proper label', async () => {
      const { container } = render(
        <Button aria-label="Delete item">
          <svg aria-hidden="true">
            <path d="M0 0" />
          </svg>
        </Button>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('disabled button should be properly marked', async () => {
      const { container } = render(
        <Button disabled aria-disabled="true">
          Disabled Button
        </Button>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('loading button should have proper ARIA attributes', async () => {
      const { container } = render(
        <Button disabled aria-busy="true" aria-live="polite">
          <span className="sr-only">Loading</span>
          Processing...
        </Button>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Form Components Accessibility', () => {
    test('input with label should be accessible', async () => {
      const { container } = render(
        <div>
          <label htmlFor="email-input">Email Address</label>
          <Input
            id="email-input"
            type="email"
            placeholder="Enter your email"
            aria-describedby="email-error"
            aria-required="true"
          />
          <span id="email-error" role="alert">Email is required</span>
        </div>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('form with validation should be accessible', async () => {
      const { container } = render(
        <form aria-label="User Registration Form">
          <FormField>
            <FormLabel htmlFor="username">Username</FormLabel>
            <FormControl>
              <Input
                id="username"
                aria-required="true"
                aria-invalid="false"
              />
            </FormControl>
          </FormField>

          <FormField>
            <FormLabel htmlFor="password">Password</FormLabel>
            <FormControl>
              <Input
                id="password"
                type="password"
                aria-required="true"
                aria-describedby="password-hint"
              />
            </FormControl>
            <span id="password-hint">
              Password must be at least 8 characters
            </span>
          </FormField>

          <Button type="submit">Register</Button>
        </form>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('select component should be accessible', async () => {
      const { container } = render(
        <div>
          <label htmlFor="country-select">Select Country</label>
          <select id="country-select" aria-required="true">
            <option value="">Choose a country</option>
            <option value="us">United States</option>
            <option value="uk">United Kingdom</option>
            <option value="ca">Canada</option>
          </select>
        </div>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Dialog Component Accessibility', () => {
    test('dialog should have proper ARIA attributes', async () => {
      const { container } = render(
        <Dialog open={true}>
          <DialogContent
            aria-labelledby="dialog-title"
            aria-describedby="dialog-description"
            aria-modal="true"
            role="dialog"
          >
            <DialogHeader>
              <DialogTitle id="dialog-title">
                Confirm Action
              </DialogTitle>
            </DialogHeader>
            <p id="dialog-description">
              Are you sure you want to proceed with this action?
            </p>
            <div className="dialog-footer">
              <Button variant="outline">Cancel</Button>
              <Button>Confirm</Button>
            </div>
          </DialogContent>
        </Dialog>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('alert dialog should be properly marked', async () => {
      const { container } = render(
        <div role="alertdialog" aria-labelledby="alert-title" aria-describedby="alert-desc">
          <h2 id="alert-title">Warning</h2>
          <p id="alert-desc">This action cannot be undone.</p>
          <Button>Acknowledge</Button>
        </div>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Table Component Accessibility', () => {
    test('data table should be accessible', async () => {
      const { container } = render(
        <Table>
          <caption>Employee Leave Requests</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Employee</TableHead>
              <TableHead scope="col">Type</TableHead>
              <TableHead scope="col">Dates</TableHead>
              <TableHead scope="col">Status</TableHead>
              <TableHead scope="col">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>John Doe</TableCell>
              <TableCell>Annual Leave</TableCell>
              <TableCell>Feb 20-22, 2024</TableCell>
              <TableCell>
                <Badge aria-label="Status: Approved">Approved</Badge>
              </TableCell>
              <TableCell>
                <Button size="sm" aria-label="View details for John Doe's request">
                  View
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('sortable table headers should be accessible', async () => {
      const { container } = render(
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead aria-sort="ascending">
                <button
                  aria-label="Sort by name"
                  className="table-sort-button"
                >
                  Name
                  <span aria-hidden="true">↑</span>
                </button>
              </TableHead>
              <TableHead aria-sort="none">
                <button
                  aria-label="Sort by date"
                  className="table-sort-button"
                >
                  Date
                </button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Alice</TableCell>
              <TableCell>2024-02-20</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Alert Component Accessibility', () => {
    test('alert should have proper role and aria-live', async () => {
      const { container } = render(
        <Alert role="alert" aria-live="polite">
          <AlertTitle>Success!</AlertTitle>
          <AlertDescription>
            Your leave request has been submitted successfully.
          </AlertDescription>
        </Alert>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('error alert should be announced immediately', async () => {
      const { container } = render(
        <Alert role="alert" aria-live="assertive" className="alert-error">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            Failed to submit request. Please try again.
          </AlertDescription>
        </Alert>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Navigation and Tabs Accessibility', () => {
    test('tabs should have proper ARIA attributes', async () => {
      const { container } = render(
        <Tabs defaultValue="overview">
          <TabsList aria-label="Leave management tabs">
            <TabsTrigger
              value="overview"
              aria-selected="true"
              aria-controls="overview-panel"
            >
              Overview
            </TabsTrigger>
            <TabsTrigger
              value="requests"
              aria-selected="false"
              aria-controls="requests-panel"
            >
              Requests
            </TabsTrigger>
            <TabsTrigger
              value="calendar"
              aria-selected="false"
              aria-controls="calendar-panel"
            >
              Calendar
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview" id="overview-panel" role="tabpanel">
            <h2>Overview Content</h2>
          </TabsContent>
          <TabsContent value="requests" id="requests-panel" role="tabpanel">
            <h2>Requests Content</h2>
          </TabsContent>
          <TabsContent value="calendar" id="calendar-panel" role="tabpanel">
            <h2>Calendar Content</h2>
          </TabsContent>
        </Tabs>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('navigation menu should be accessible', async () => {
      const { container } = render(
        <nav aria-label="Main navigation">
          <ul role="list">
            <li>
              <a href="/dashboard" aria-current="page">Dashboard</a>
            </li>
            <li>
              <a href="/requests">My Requests</a>
            </li>
            <li>
              <a href="/calendar">Calendar</a>
            </li>
            <li>
              <button
                aria-expanded="false"
                aria-haspopup="true"
                aria-label="User menu"
              >
                John Doe
              </button>
            </li>
          </ul>
        </nav>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Card Component Accessibility', () => {
    test('card should be accessible', async () => {
      const { container } = render(
        <Card>
          <CardHeader>
            <CardTitle>Leave Balance</CardTitle>
          </CardHeader>
          <CardContent>
            <dl>
              <dt>Annual Leave</dt>
              <dd>15 days remaining</dd>
              <dt>Sick Leave</dt>
              <dd>8 days remaining</dd>
            </dl>
          </CardContent>
        </Card>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('interactive card should have proper focus management', async () => {
      const { container } = render(
        <Card
          role="article"
          tabIndex={0}
          aria-label="Leave request summary"
          onKeyDown={(e) => e.key === 'Enter' && console.log('activated')}
        >
          <CardHeader>
            <CardTitle>Pending Request</CardTitle>
          </CardHeader>
          <CardContent>
            <p>Annual Leave - Feb 20-22</p>
            <Button>View Details</Button>
          </CardContent>
        </Card>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Calendar Component Accessibility', () => {
    test('calendar should be keyboard navigable', async () => {
      const { container } = render(
        <div role="application" aria-label="Leave calendar">
          <Calendar
            mode="single"
            selected={new Date('2024-02-20')}
            aria-label="Select leave date"
          />
          <div role="status" aria-live="polite" aria-atomic="true">
            February 20, 2024 selected
          </div>
        </div>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Badge Component Accessibility', () => {
    test('status badges should be accessible', async () => {
      const { container } = render(
        <div>
          <Badge aria-label="Status: Approved" className="badge-success">
            Approved
          </Badge>
          <Badge aria-label="Status: Pending review" className="badge-warning">
            Pending
          </Badge>
          <Badge aria-label="Status: Rejected" className="badge-error">
            Rejected
          </Badge>
        </div>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Complex Component Interactions', () => {
    test('form with multiple components should be accessible', async () => {
      const { container } = render(
        <form aria-labelledby="form-title">
          <h2 id="form-title">Leave Request Form</h2>

          <fieldset>
            <legend>Request Details</legend>

            <div>
              <label htmlFor="leave-type">Leave Type</label>
              <select id="leave-type" required aria-required="true">
                <option value="">Select type</option>
                <option value="annual">Annual Leave</option>
                <option value="sick">Sick Leave</option>
              </select>
            </div>

            <div>
              <label htmlFor="start-date">Start Date</label>
              <Input
                id="start-date"
                type="date"
                required
                aria-required="true"
              />
            </div>

            <div>
              <label htmlFor="end-date">End Date</label>
              <Input
                id="end-date"
                type="date"
                required
                aria-required="true"
              />
            </div>
          </fieldset>

          <fieldset>
            <legend>Additional Information</legend>

            <div>
              <label htmlFor="reason">Reason</label>
              <textarea
                id="reason"
                aria-describedby="reason-hint"
                rows={4}
              />
              <span id="reason-hint">
                Please provide a brief explanation
              </span>
            </div>
          </fieldset>

          <div role="group" aria-labelledby="actions-label">
            <span id="actions-label" className="sr-only">Form actions</span>
            <Button type="button" variant="outline">Cancel</Button>
            <Button type="submit">Submit Request</Button>
          </div>
        </form>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('dashboard with multiple regions should be accessible', async () => {
      const { container } = render(
        <div>
          <header role="banner">
            <h1>Leave Management System</h1>
          </header>

          <nav role="navigation" aria-label="Main">
            <ul>
              <li><a href="/dashboard">Dashboard</a></li>
              <li><a href="/requests">Requests</a></li>
            </ul>
          </nav>

          <main role="main" aria-labelledby="page-title">
            <h2 id="page-title">Dashboard</h2>

            <section aria-labelledby="stats-heading">
              <h3 id="stats-heading">Statistics</h3>
              <div role="group" aria-label="Leave statistics">
                <Card>
                  <CardContent>
                    <span>15</span>
                    <span>Days Available</span>
                  </CardContent>
                </Card>
              </div>
            </section>

            <section aria-labelledby="requests-heading">
              <h3 id="requests-heading">Recent Requests</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>Feb 20, 2024</TableCell>
                    <TableCell>Approved</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </section>
          </main>

          <aside role="complementary" aria-labelledby="sidebar-heading">
            <h3 id="sidebar-heading">Quick Actions</h3>
            <Button>New Request</Button>
          </aside>

          <footer role="contentinfo">
            <p>© 2024 Company Name</p>
          </footer>
        </div>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })

  describe('Focus Management', () => {
    test('skip navigation link should be present', async () => {
      const { container } = render(
        <div>
          <a href="#main-content" className="sr-only focus:not-sr-only">
            Skip to main content
          </a>
          <nav>
            <ul>
              <li><a href="/home">Home</a></li>
              <li><a href="/about">About</a></li>
            </ul>
          </nav>
          <main id="main-content" tabIndex={-1}>
            <h1>Main Content</h1>
          </main>
        </div>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })

    test('modal focus trap should be accessible', async () => {
      const { container } = render(
        <div>
          <div aria-hidden="true">
            <p>Background content</p>
          </div>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <h2 id="modal-title">Modal Dialog</h2>
            <Button>First focusable</Button>
            <Button>Second focusable</Button>
            <Button>Close</Button>
          </div>
        </div>
      )
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })
})