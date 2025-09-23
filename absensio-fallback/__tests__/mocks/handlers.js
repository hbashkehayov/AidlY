import { http, HttpResponse } from 'msw'

const BASE_URL = 'http://localhost:3000'

export const handlers = [
  // Leave balance API endpoints (with absolute URLs for fetch)
  http.get('http://localhost:3000/api/leave-balance/reset', () => {
    return HttpResponse.json({
      balance: {
        annual: 21,
        carryForward: 0,
        used: 5,
        remaining: 16
      },
      currentYear: 2024,
      needsReset: false
    })
  }),

  // Also handle relative URL pattern
  http.get('/api/leave-balance/reset', () => {
    return HttpResponse.json({
      balance: {
        annual: 21,
        carryForward: 0,
        used: 5,
        remaining: 16
      },
      currentYear: 2024,
      needsReset: false
    })
  }),

  http.post(`${BASE_URL}/api/leave-balance/reset`, async ({ request }) => {
    const body = await request.json()
    return HttpResponse.json({
      success: true,
      message: 'Leave balance reset successfully',
      userId: body.userId,
      carryForwardDays: body.carryForwardDays || 0
    })
  }),

  // Also handle relative URL pattern
  http.post('/api/leave-balance/reset', async ({ request }) => {
    const body = await request.json()
    return HttpResponse.json({
      success: true,
      message: 'Leave balance reset successfully',
      userId: body.userId,
      carryForwardDays: body.carryForwardDays || 0
    })
  }),

  // Leave requests API endpoints
  http.get(`${BASE_URL}/api/leave-requests`, () => {
    return HttpResponse.json({
      data: [
        {
          id: 'req-1',
          user_id: 'user-123',
          type: 'paid',
          status: 'approved',
          start_date: '2024-03-15',
          end_date: '2024-03-20',
          working_days: 5,
          note: 'Family vacation',
          created_at: '2024-03-01T00:00:00Z',
          updated_at: '2024-03-16T10:00:00Z'
        },
        {
          id: 'req-2',
          user_id: 'user-123',
          type: 'sick',
          status: 'pending',
          start_date: '2024-04-10',
          end_date: '2024-04-10',
          working_days: 1,
          note: 'Medical appointment',
          created_at: '2024-04-01T00:00:00Z',
          updated_at: '2024-04-01T00:00:00Z'
        }
      ]
    })
  }),

  http.post(`${BASE_URL}/api/leave-requests`, async ({ request }) => {
    const body = await request.json()

    // Validate required fields
    if (!body.user_id || !body.start_date || !body.end_date) {
      return HttpResponse.json({
        error: 'Missing required fields in validation'
      }, { status: 400 })
    }

    return HttpResponse.json({
      data: {
        id: 'req-new',
        user_id: body.user_id,
        type: body.type,
        status: 'pending',
        start_date: body.start_date,
        end_date: body.end_date,
        working_days: body.working_days,
        note: body.note,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    }, { status: 201 })
  }),

  http.delete(`${BASE_URL}/api/leave-requests/:id/cancel`, ({ params }) => {
    const { id } = params
    if (id === 'not-found') {
      return HttpResponse.json({
        error: 'Leave request not found'
      }, { status: 404 })
    }
    return HttpResponse.json({
      data: {
        id: id,
        status: 'cancelled',
        cancelled_at: new Date().toISOString()
      }
    })
  }),

  http.put(`${BASE_URL}/api/leave-requests/:id/approve`, ({ params }) => {
    const { id } = params
    return HttpResponse.json({
      data: {
        id: id,
        status: 'approved',
        approved_at: new Date().toISOString(),
        approver_id: 'lead-123'
      }
    })
  }),

  http.put(`${BASE_URL}/api/leave-requests/:id/reject`, async ({ params, request }) => {
    const { id } = params
    const body = await request.json()

    if (!body.reason) {
      return HttpResponse.json({
        error: 'Rejection reason is required'
      }, { status: 400 })
    }

    return HttpResponse.json({
      data: {
        id: id,
        status: 'rejected',
        rejection_reason: body.reason,
        rejected_at: new Date().toISOString(),
        rejected_by: 'lead-123'
      }
    })
  }),

  // File upload endpoint
  http.post(`${BASE_URL}/api/leave-requests/upload`, () => {
    return HttpResponse.json({
      data: {
        file_url: '/files/test.txt',
        file_name: 'test.txt',
        id: 'file-123',
        originalName: 'test.txt',
        fileName: 'uploads/test-123.txt',
        url: '/files/test-123.txt',
        size: 12,
        type: 'text/plain',
        uploadedAt: new Date().toISOString()
      }
    }, { status: 200 })
  }),

  // Leave balance current
  http.get(`${BASE_URL}/api/leave-balance/current`, () => {
    return HttpResponse.json({
      data: {
        annual_leave: 21,
        sick_leave: 10,
        used_annual: 5,
        used_sick: 2,
        remaining_annual: 16,
        remaining_sick: 8
      }
    })
  }),

  // Dashboard stats
  http.get(`${BASE_URL}/api/dashboard/stats`, () => {
    return HttpResponse.json({
      data: {
        total_requests: 45,
        pending_requests: 3,
        approved_requests: 38,
        team_on_leave_today: 2
      }
    })
  }),

  // Reports
  http.get(`${BASE_URL}/api/reports/leave-summary`, () => {
    return HttpResponse.json({
      data: {
        summary: [
          { type: 'annual', total: 180, approved: 150 },
          { type: 'sick', total: 45, approved: 40 }
        ]
      }
    })
  }),

  // Admin dashboard
  http.get(`${BASE_URL}/api/admin/dashboard`, () => {
    return HttpResponse.json({
      data: { message: 'Admin dashboard data' }
    })
  }),

  // Teams and users
  http.get(`${BASE_URL}/api/teams`, () => {
    return HttpResponse.json({
      data: [
        {
          id: 'team-1',
          name: 'Engineering Team',
          description: 'Software development team',
          team_leader_id: 'lead-123',
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        }
      ]
    })
  }),

  http.get(`${BASE_URL}/api/users`, () => {
    return HttpResponse.json({
      data: [
        {
          id: 'user-123',
          email: 'employee@test.com',
          full_name: 'Test Employee',
          role: 'employee',
          team_id: 'team-1',
          annual_leave_days: 21,
          used_leave_days: 5,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        },
        {
          id: 'lead-123',
          email: 'lead@test.com',
          full_name: 'Team Lead',
          role: 'team_lead',
          team_id: 'team-1',
          annual_leave_days: 21,
          used_leave_days: 8,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z'
        }
      ]
    })
  }),

  // Error scenarios and authorization tests
  http.get(`${BASE_URL}/api/leave-requests/unauthorized`, () => {
    return HttpResponse.json({
      error: 'Unauthorized access'
    }, { status: 401 })
  }),

  http.get(`${BASE_URL}/api/protected-resource`, () => {
    return HttpResponse.json({
      error: 'Invalid credentials'
    }, { status: 401 })
  }),

  http.get(`${BASE_URL}/api/leave-requests/error`, () => {
    return new HttpResponse(null, {
      status: 500,
      statusText: 'Internal Server Error',
    })
  })
]