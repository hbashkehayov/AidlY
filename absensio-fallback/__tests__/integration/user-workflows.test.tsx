import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SessionProvider } from 'next-auth/react'
import { setupServer } from 'msw/node'
import { rest } from 'msw'

// Mock components for integration testing
import Dashboard from '@/app/dashboard/page'
import LeaveRequestsPage from '@/app/dashboard/requests/page'
import ApprovalsPage from '@/app/dashboard/approvals/page'
import CalendarPage from '@/app/dashboard/calendar/page'

// Setup MSW server for API mocking
const server = setupServer(
  rest.get('/api/auth/session', (req, res, ctx) => {
    return res(ctx.json({
      user: {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        role: 'employee'
      }
    }))
  }),

  rest.get('/api/leave-balance/:userId', (req, res, ctx) => {
    return res(ctx.json({
      annual_leave: 20,
      sick_leave: 10,
      personal_leave: 5,
      used_annual: 5,
      used_sick: 2,
      used_personal: 1
    }))
  }),

  rest.get('/api/leave-requests', (req, res, ctx) => {
    return res(ctx.json([
      {
        id: 'req-1',
        user_id: 'user-123',
        type: 'annual_leave',
        start_date: '2024-02-15',
        end_date: '2024-02-16',
        status: 'approved',
        reason: 'Family vacation'
      },
      {
        id: 'req-2',
        user_id: 'user-123',
        type: 'sick_leave',
        start_date: '2024-02-20',
        end_date: '2024-02-21',
        status: 'pending',
        reason: 'Medical appointment'
      }
    ]))
  })
)

// Enable API mocking
beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

// Test wrapper with all providers
const createTestWrapper = (session = {}) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  })

  return ({ children }: { children: React.ReactNode }) => (
    <SessionProvider session={session as any}>
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    </SessionProvider>
  )
}

describe('User Workflow Integration Tests', () => {
  describe('Employee Leave Request Workflow', () => {
    test('complete employee leave request journey', async () => {
      const user = userEvent.setup()

      // Mock successful leave request submission
      server.use(
        rest.post('/api/leave-requests', (req, res, ctx) => {
          return res(ctx.json({
            id: 'new-req-123',
            status: 'pending',
            message: 'Leave request submitted successfully'
          }))
        })
      )

      // Step 1: User logs in and views dashboard
      const { rerender } = render(<Dashboard />, {
        wrapper: createTestWrapper({
          user: {
            id: 'user-123',
            email: 'employee@example.com',
            role: 'employee'
          }
        })
      })

      await waitFor(() => {
        expect(screen.getByText(/welcome back/i)).toBeInTheDocument()
        expect(screen.getByText(/15 days/i)).toBeInTheDocument() // Annual leave balance
      })

      // Step 2: Navigate to leave requests
      rerender(<LeaveRequestsPage />)

      await waitFor(() => {
        expect(screen.getByText(/my leave requests/i)).toBeInTheDocument()
        expect(screen.getByText(/family vacation/i)).toBeInTheDocument() // Existing request
      })

      // Step 3: Create new leave request
      const newRequestButton = screen.getByRole('button', { name: /new request/i })
      await user.click(newRequestButton)

      // Fill out the form
      const leaveTypeSelect = screen.getByLabelText(/leave type/i)
      await user.click(leaveTypeSelect)
      await user.click(screen.getByText(/annual leave/i))

      await user.type(screen.getByLabelText(/start date/i), '2024-03-01')
      await user.type(screen.getByLabelText(/end date/i), '2024-03-05')
      await user.type(screen.getByLabelText(/reason/i), 'Spring vacation')

      // Submit request
      const submitButton = screen.getByRole('button', { name: /submit request/i })
      await user.click(submitButton)

      await waitFor(() => {
        expect(screen.getByText(/request submitted successfully/i)).toBeInTheDocument()
      })

      // Step 4: Verify request appears in list
      server.use(
        rest.get('/api/leave-requests', (req, res, ctx) => {
          return res(ctx.json([
            {
              id: 'new-req-123',
              user_id: 'user-123',
              type: 'annual_leave',
              start_date: '2024-03-01',
              end_date: '2024-03-05',
              status: 'pending',
              reason: 'Spring vacation'
            }
          ]))
        })
      )

      rerender(<LeaveRequestsPage />)

      await waitFor(() => {
        expect(screen.getByText(/spring vacation/i)).toBeInTheDocument()
        expect(screen.getByText(/pending/i)).toBeInTheDocument()
      })

      // Step 5: Check calendar view
      rerender(<CalendarPage />)

      await waitFor(() => {
        expect(screen.getByText(/march 2024/i)).toBeInTheDocument()
        // Verify leave request appears on calendar
        const march1 = screen.getByText('1')
        expect(march1.closest('[data-leave-request]')).toBeInTheDocument()
      })
    })

    test('employee cancels pending leave request', async () => {
      const user = userEvent.setup()

      server.use(
        rest.delete('/api/leave-requests/:id/cancel', (req, res, ctx) => {
          return res(ctx.json({
            message: 'Leave request cancelled successfully'
          }))
        })
      )

      render(<LeaveRequestsPage />, {
        wrapper: createTestWrapper({
          user: {
            id: 'user-123',
            email: 'employee@example.com',
            role: 'employee'
          }
        })
      })

      await waitFor(() => {
        expect(screen.getByText(/medical appointment/i)).toBeInTheDocument()
      })

      // Find and click cancel button for pending request
      const pendingRow = screen.getByText(/medical appointment/i).closest('tr')
      const cancelButton = within(pendingRow!).getByRole('button', { name: /cancel/i })

      await user.click(cancelButton)

      // Confirm cancellation
      await waitFor(() => {
        expect(screen.getByText(/are you sure/i)).toBeInTheDocument()
      })

      const confirmButton = screen.getByRole('button', { name: /yes, cancel/i })
      await user.click(confirmButton)

      await waitFor(() => {
        expect(screen.getByText(/request cancelled successfully/i)).toBeInTheDocument()
      })
    })
  })

  describe('Manager Approval Workflow', () => {
    test('manager approves team member leave request', async () => {
      const user = userEvent.setup()

      // Setup manager session
      const managerSession = {
        user: {
          id: 'manager-123',
          email: 'manager@example.com',
          role: 'team_lead',
          team_id: 'team-1'
        }
      }

      // Mock team member requests
      server.use(
        rest.get('/api/leave-requests/pending', (req, res, ctx) => {
          return res(ctx.json([
            {
              id: 'req-pending-1',
              user_id: 'employee-456',
              user_name: 'John Doe',
              type: 'annual_leave',
              start_date: '2024-02-25',
              end_date: '2024-02-27',
              status: 'pending',
              reason: 'Personal time off',
              days: 3
            }
          ]))
        }),

        rest.post('/api/leave-requests/:id/approve', (req, res, ctx) => {
          return res(ctx.json({
            message: 'Leave request approved',
            status: 'approved'
          }))
        })
      )

      render(<ApprovalsPage />, {
        wrapper: createTestWrapper(managerSession)
      })

      await waitFor(() => {
        expect(screen.getByText(/pending approvals/i)).toBeInTheDocument()
        expect(screen.getByText(/john doe/i)).toBeInTheDocument()
      })

      // Review request details
      const requestRow = screen.getByText(/john doe/i).closest('tr')
      expect(within(requestRow!).getByText(/3 days/i)).toBeInTheDocument()
      expect(within(requestRow!).getByText(/personal time off/i)).toBeInTheDocument()

      // Approve request
      const approveButton = within(requestRow!).getByRole('button', { name: /approve/i })
      await user.click(approveButton)

      // Add approval comment
      await waitFor(() => {
        expect(screen.getByText(/add approval comment/i)).toBeInTheDocument()
      })

      const commentInput = screen.getByPlaceholderText(/optional comment/i)
      await user.type(commentInput, 'Approved. Enjoy your time off!')

      const confirmApprove = screen.getByRole('button', { name: /confirm approval/i })
      await user.click(confirmApprove)

      await waitFor(() => {
        expect(screen.getByText(/request approved successfully/i)).toBeInTheDocument()
        expect(screen.queryByText(/john doe/i)).not.toBeInTheDocument() // Request removed from pending
      })
    })

    test('manager rejects leave request with reason', async () => {
      const user = userEvent.setup()

      const managerSession = {
        user: {
          id: 'manager-123',
          email: 'manager@example.com',
          role: 'team_lead'
        }
      }

      server.use(
        rest.get('/api/leave-requests/pending', (req, res, ctx) => {
          return res(ctx.json([
            {
              id: 'req-reject-1',
              user_id: 'employee-789',
              user_name: 'Jane Smith',
              type: 'annual_leave',
              start_date: '2024-03-15',
              end_date: '2024-03-30',
              status: 'pending',
              reason: 'Extended vacation',
              days: 12
            }
          ]))
        }),

        rest.post('/api/leave-requests/:id/reject', (req, res, ctx) => {
          return res(ctx.json({
            message: 'Leave request rejected',
            status: 'rejected'
          }))
        })
      )

      render(<ApprovalsPage />, {
        wrapper: createTestWrapper(managerSession)
      })

      await waitFor(() => {
        expect(screen.getByText(/jane smith/i)).toBeInTheDocument()
        expect(screen.getByText(/12 days/i)).toBeInTheDocument()
      })

      // Click reject button
      const requestRow = screen.getByText(/jane smith/i).closest('tr')
      const rejectButton = within(requestRow!).getByRole('button', { name: /reject/i })
      await user.click(rejectButton)

      // Provide rejection reason
      await waitFor(() => {
        expect(screen.getByText(/rejection reason/i)).toBeInTheDocument()
      })

      const reasonInput = screen.getByPlaceholderText(/please provide a reason/i)
      await user.type(reasonInput, 'Too many team members on leave during this period. Please reschedule.')

      const confirmReject = screen.getByRole('button', { name: /confirm rejection/i })
      await user.click(confirmReject)

      await waitFor(() => {
        expect(screen.getByText(/request rejected/i)).toBeInTheDocument()
      })
    })

    test('manager views team calendar and coverage', async () => {
      const user = userEvent.setup()

      const managerSession = {
        user: {
          id: 'manager-123',
          email: 'manager@example.com',
          role: 'team_lead',
          team_id: 'team-1'
        }
      }

      server.use(
        rest.get('/api/teams/:teamId/calendar', (req, res, ctx) => {
          return res(ctx.json({
            team_members: [
              { id: 'emp-1', name: 'John Doe' },
              { id: 'emp-2', name: 'Jane Smith' },
              { id: 'emp-3', name: 'Bob Johnson' }
            ],
            leave_requests: [
              {
                user_id: 'emp-1',
                start_date: '2024-02-26',
                end_date: '2024-02-27',
                type: 'annual_leave'
              },
              {
                user_id: 'emp-2',
                start_date: '2024-02-27',
                end_date: '2024-02-28',
                type: 'sick_leave'
              }
            ],
            coverage: {
              '2024-02-26': { available: 2, on_leave: 1 },
              '2024-02-27': { available: 1, on_leave: 2 },
              '2024-02-28': { available: 2, on_leave: 1 }
            }
          }))
        })
      )

      render(<CalendarPage />, {
        wrapper: createTestWrapper(managerSession)
      })

      await waitFor(() => {
        expect(screen.getByText(/team calendar/i)).toBeInTheDocument()
        expect(screen.getByText(/coverage view/i)).toBeInTheDocument()
      })

      // Switch to coverage view
      const coverageTab = screen.getByRole('tab', { name: /coverage/i })
      await user.click(coverageTab)

      await waitFor(() => {
        // Check coverage warnings
        expect(screen.getByText(/low coverage on feb 27/i)).toBeInTheDocument()
        expect(screen.getByText(/1 available, 2 on leave/i)).toBeInTheDocument()
      })

      // View specific day details
      const feb27 = screen.getByText('27')
      await user.click(feb27)

      await waitFor(() => {
        expect(screen.getByText(/john doe - annual leave/i)).toBeInTheDocument()
        expect(screen.getByText(/jane smith - sick leave/i)).toBeInTheDocument()
        expect(screen.getByText(/bob johnson - available/i)).toBeInTheDocument()
      })
    })
  })

  describe('HR/Admin Workflow', () => {
    test('HR admin manages user leave balances', async () => {
      const user = userEvent.setup()

      const adminSession = {
        user: {
          id: 'admin-123',
          email: 'admin@example.com',
          role: 'admin'
        }
      }

      server.use(
        rest.get('/api/users', (req, res, ctx) => {
          return res(ctx.json([
            {
              id: 'user-1',
              name: 'Employee One',
              email: 'emp1@example.com',
              annual_leave: 20,
              used_annual: 10,
              sick_leave: 10,
              used_sick: 3
            },
            {
              id: 'user-2',
              name: 'Employee Two',
              email: 'emp2@example.com',
              annual_leave: 15,
              used_annual: 15,
              sick_leave: 10,
              used_sick: 5
            }
          ]))
        }),

        rest.patch('/api/users/:id/leave-balance', (req, res, ctx) => {
          return res(ctx.json({
            message: 'Leave balance updated successfully'
          }))
        })
      )

      render(<Dashboard />, {
        wrapper: createTestWrapper(adminSession)
      })

      // Navigate to user management
      const usersLink = screen.getByRole('link', { name: /manage users/i })
      await user.click(usersLink)

      await waitFor(() => {
        expect(screen.getByText(/employee one/i)).toBeInTheDocument()
        expect(screen.getByText(/employee two/i)).toBeInTheDocument()
      })

      // Check Employee Two with exhausted leave
      const emp2Row = screen.getByText(/employee two/i).closest('tr')
      expect(within(emp2Row!).getByText(/0 days remaining/i)).toBeInTheDocument()

      // Edit leave balance
      const editButton = within(emp2Row!).getByRole('button', { name: /edit balance/i })
      await user.click(editButton)

      await waitFor(() => {
        expect(screen.getByText(/adjust leave balance/i)).toBeInTheDocument()
      })

      // Add additional leave days
      const additionalDaysInput = screen.getByLabelText(/additional annual leave/i)
      await user.clear(additionalDaysInput)
      await user.type(additionalDaysInput, '5')

      const reasonInput = screen.getByLabelText(/reason for adjustment/i)
      await user.type(reasonInput, 'Compensation for overtime work')

      const saveButton = screen.getByRole('button', { name: /save changes/i })
      await user.click(saveButton)

      await waitFor(() => {
        expect(screen.getByText(/balance updated successfully/i)).toBeInTheDocument()
      })
    })

    test('HR generates leave reports', async () => {
      const user = userEvent.setup()

      const adminSession = {
        user: {
          id: 'admin-123',
          email: 'hr@example.com',
          role: 'admin'
        }
      }

      server.use(
        rest.post('/api/reports/generate', (req, res, ctx) => {
          return res(ctx.json({
            report_id: 'report-123',
            status: 'processing',
            message: 'Report generation started'
          }))
        }),

        rest.get('/api/reports/:id/status', (req, res, ctx) => {
          return res(ctx.json({
            status: 'completed',
            download_url: '/api/reports/report-123/download'
          }))
        })
      )

      render(<Dashboard />, {
        wrapper: createTestWrapper(adminSession)
      })

      // Navigate to reports
      const reportsLink = screen.getByRole('link', { name: /reports/i })
      await user.click(reportsLink)

      await waitFor(() => {
        expect(screen.getByText(/generate reports/i)).toBeInTheDocument()
      })

      // Select report type
      const reportTypeSelect = screen.getByLabelText(/report type/i)
      await user.click(reportTypeSelect)
      await user.click(screen.getByText(/monthly leave summary/i))

      // Select date range
      const startDateInput = screen.getByLabelText(/start date/i)
      const endDateInput = screen.getByLabelText(/end date/i)

      await user.type(startDateInput, '2024-02-01')
      await user.type(endDateInput, '2024-02-29')

      // Select departments
      const departmentSelect = screen.getByLabelText(/departments/i)
      await user.click(departmentSelect)
      await user.click(screen.getByText(/all departments/i))

      // Generate report
      const generateButton = screen.getByRole('button', { name: /generate report/i })
      await user.click(generateButton)

      await waitFor(() => {
        expect(screen.getByText(/generating report/i)).toBeInTheDocument()
      })

      // Wait for completion
      await waitFor(() => {
        expect(screen.getByText(/report ready/i)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /download report/i })).toBeInTheDocument()
      }, { timeout: 5000 })
    })
  })

  describe('Multi-Role Collaboration Workflow', () => {
    test('complete leave request lifecycle with multiple actors', async () => {
      const user = userEvent.setup()

      // Step 1: Employee submits request
      const employeeSession = {
        user: {
          id: 'emp-123',
          email: 'employee@example.com',
          role: 'employee',
          team_id: 'team-1'
        }
      }

      server.use(
        rest.post('/api/leave-requests', (req, res, ctx) => {
          return res(ctx.json({
            id: 'lifecycle-req-1',
            status: 'pending',
            message: 'Request submitted for approval'
          }))
        }),

        rest.post('/api/notifications/send', (req, res, ctx) => {
          return res(ctx.json({
            sent_to: ['manager-123'],
            message: 'Notification sent to manager'
          }))
        })
      )

      const { rerender } = render(<LeaveRequestsPage />, {
        wrapper: createTestWrapper(employeeSession)
      })

      // Employee creates request
      const newRequestButton = screen.getByRole('button', { name: /new request/i })
      await user.click(newRequestButton)

      // Fill and submit form
      await user.click(screen.getByLabelText(/leave type/i))
      await user.click(screen.getByText(/annual leave/i))
      await user.type(screen.getByLabelText(/start date/i), '2024-03-10')
      await user.type(screen.getByLabelText(/end date/i), '2024-03-12')
      await user.type(screen.getByLabelText(/reason/i), 'Family event')
      await user.click(screen.getByRole('button', { name: /submit request/i }))

      await waitFor(() => {
        expect(screen.getByText(/request submitted/i)).toBeInTheDocument()
      })

      // Step 2: Manager receives and reviews request
      const managerSession = {
        user: {
          id: 'manager-123',
          email: 'manager@example.com',
          role: 'team_lead',
          team_id: 'team-1'
        }
      }

      server.use(
        rest.get('/api/leave-requests/pending', (req, res, ctx) => {
          return res(ctx.json([
            {
              id: 'lifecycle-req-1',
              user_id: 'emp-123',
              user_name: 'John Employee',
              type: 'annual_leave',
              start_date: '2024-03-10',
              end_date: '2024-03-12',
              status: 'pending',
              reason: 'Family event',
              days: 3,
              leave_balance: { annual: 15, used: 5 }
            }
          ]))
        })
      )

      rerender(<ApprovalsPage />)

      await waitFor(() => {
        expect(screen.getByText(/john employee/i)).toBeInTheDocument()
        expect(screen.getByText(/family event/i)).toBeInTheDocument()
      })

      // Manager checks team coverage before approving
      const checkCoverageButton = screen.getByRole('button', { name: /check coverage/i })
      await user.click(checkCoverageButton)

      await waitFor(() => {
        expect(screen.getByText(/team coverage for march 10-12/i)).toBeInTheDocument()
        expect(screen.getByText(/3 of 5 available/i)).toBeInTheDocument()
      })

      // Manager approves
      await user.click(screen.getByRole('button', { name: /approve/i }))
      await user.type(screen.getByPlaceholderText(/optional comment/i), 'Approved. Have a great time!')
      await user.click(screen.getByRole('button', { name: /confirm approval/i }))

      await waitFor(() => {
        expect(screen.getByText(/approved successfully/i)).toBeInTheDocument()
      })

      // Step 3: HR/Admin monitors and generates report
      const adminSession = {
        user: {
          id: 'admin-123',
          email: 'admin@example.com',
          role: 'admin'
        }
      }

      server.use(
        rest.get('/api/dashboard/stats', (req, res, ctx) => {
          return res(ctx.json({
            total_requests_today: 5,
            pending_approvals: 2,
            employees_on_leave: 8,
            upcoming_leaves: 12
          }))
        })
      )

      rerender(<Dashboard />)

      await waitFor(() => {
        expect(screen.getByText(/5 requests today/i)).toBeInTheDocument()
        expect(screen.getByText(/2 pending approvals/i)).toBeInTheDocument()
        expect(screen.getByText(/8 on leave/i)).toBeInTheDocument()
      })

      // Step 4: Employee receives notification and views approved request
      rerender(<LeaveRequestsPage />)

      server.use(
        rest.get('/api/leave-requests', (req, res, ctx) => {
          return res(ctx.json([
            {
              id: 'lifecycle-req-1',
              user_id: 'emp-123',
              type: 'annual_leave',
              start_date: '2024-03-10',
              end_date: '2024-03-12',
              status: 'approved',
              reason: 'Family event',
              approved_by: 'manager-123',
              approval_comment: 'Approved. Have a great time!'
            }
          ]))
        })
      )

      await waitFor(() => {
        expect(screen.getByText(/family event/i)).toBeInTheDocument()
        expect(screen.getByText(/approved/i)).toBeInTheDocument()
        expect(screen.getByText(/have a great time/i)).toBeInTheDocument()
      })
    })
  })
})