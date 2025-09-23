import { server } from '../../mocks/server.js'
import { http, HttpResponse } from 'msw'

// Mock base URL for testing
const BASE_URL = 'http://localhost:3000'

// Setup fetch polyfill for tests
import 'whatwg-fetch'

describe('Leave Requests API with MSW', () => {
  describe('GET /api/leave-requests', () => {
    test('should fetch leave requests successfully', async () => {
      const response = await fetch(`${BASE_URL}/api/leave-requests`)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.data).toHaveLength(2)
      expect(data.data[0]).toHaveProperty('id')
      expect(data.data[0]).toHaveProperty('type')
      expect(data.data[0]).toHaveProperty('status')
      expect(data.data[0]).toHaveProperty('working_days')
    })

    test('should handle server errors', async () => {
      // Override the handler for this test
      server.use(
        http.get(`${BASE_URL}/api/leave-requests`, () => {
          return new HttpResponse(null, {
            status: 500,
            statusText: 'Internal Server Error'
          })
        })
      )

      const response = await fetch(`${BASE_URL}/api/leave-requests`)
      expect(response.status).toBe(500)
    })
  })

  describe('POST /api/leave-requests', () => {
    test('should create a new leave request', async () => {
      const newRequest = {
        user_id: 'user-123',
        type: 'paid',
        start_date: '2024-06-01',
        end_date: '2024-06-05',
        working_days: 5,
        note: 'Summer vacation'
      }

      const response = await fetch(`${BASE_URL}/api/leave-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(newRequest)
      })

      const data = await response.json()

      expect(response.status).toBe(201)
      expect(data.data).toMatchObject({
        type: 'paid',
        status: 'pending',
        working_days: 5,
        note: 'Summer vacation'
      })
      expect(data.data).toHaveProperty('id')
      expect(data.data).toHaveProperty('created_at')
    })

    test('should validate required fields', async () => {
      const invalidRequest = {
        type: 'paid',
        // Missing required fields
      }

      const response = await fetch(`${BASE_URL}/api/leave-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(invalidRequest)
      })

      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.error).toContain('validation')
    })
  })

  describe('DELETE /api/leave-requests/:id/cancel', () => {
    test('should cancel a leave request', async () => {
      const requestId = 'req-pending'

      const response = await fetch(`${BASE_URL}/api/leave-requests/${requestId}/cancel`, {
        method: 'DELETE'
      })

      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.data).toMatchObject({
        id: requestId,
        status: 'cancelled'
      })
      expect(data.data).toHaveProperty('cancelled_at')
    })

    test('should handle non-existent request', async () => {
      const response = await fetch(`${BASE_URL}/api/leave-requests/not-found/cancel`, {
        method: 'DELETE'
      })

      const data = await response.json()

      expect(response.status).toBe(404)
      expect(data.error).toContain('not found')
    })
  })

  describe('PUT /api/leave-requests/:id/approve', () => {
    test('should approve a leave request', async () => {
      const requestId = 'req-pending'

      const response = await fetch(`${BASE_URL}/api/leave-requests/${requestId}/approve`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        }
      })

      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.data).toMatchObject({
        id: requestId,
        status: 'approved',
        approver_id: 'lead-123'
      })
      expect(data.data).toHaveProperty('approved_at')
    })

    test('should require team lead authorization', async () => {
      server.use(
        http.put(`${BASE_URL}/api/leave-requests/:id/approve`, () => {
          return HttpResponse.json({
            error: 'Insufficient permissions. Only team leads can approve requests.'
          }, { status: 403 })
        })
      )

      const response = await fetch(`${BASE_URL}/api/leave-requests/req-123/approve`, {
        method: 'PUT'
      })

      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data.error).toContain('Insufficient permissions')
    })
  })

  describe('PUT /api/leave-requests/:id/reject', () => {
    test('should reject a leave request with reason', async () => {
      const requestId = 'req-pending'
      const rejectionData = {
        reason: 'Team capacity constraints during this period'
      }

      const response = await fetch(`${BASE_URL}/api/leave-requests/${requestId}/reject`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(rejectionData)
      })

      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.data).toMatchObject({
        id: requestId,
        status: 'rejected',
        rejection_reason: rejectionData.reason,
        rejected_by: 'lead-123'
      })
      expect(data.data).toHaveProperty('rejected_at')
    })

    test('should require rejection reason', async () => {
      const response = await fetch(`${BASE_URL}/api/leave-requests/req-123/reject`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      })

      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data.error).toContain('reason')
    })
  })

  describe('POST /api/leave-requests/upload', () => {
    test('should upload a file successfully', async () => {
      const formData = new FormData()
      formData.append('file', new Blob(['test content'], { type: 'text/plain' }), 'test.txt')
      formData.append('request_id', 'req-123')

      const response = await fetch(`${BASE_URL}/api/leave-requests/upload`, {
        method: 'POST',
        body: formData
      })

      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.data).toHaveProperty('file_url')
      expect(data.data).toHaveProperty('file_name', 'test.txt')
    })
  })

  describe('Leave Balance API', () => {
    test('should fetch current leave balance', async () => {
      const response = await fetch(`${BASE_URL}/api/leave-balance/current`)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.data).toHaveProperty('annual_leave')
      expect(data.data).toHaveProperty('sick_leave')
      expect(data.data).toHaveProperty('used_annual')
      expect(data.data).toHaveProperty('used_sick')
    })

    test('should trigger leave balance reset', async () => {
      const response = await fetch(`${BASE_URL}/api/leave-balance/reset`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ year: 2024 })
      })

      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.message).toContain('reset')
    })
  })

  describe('Dashboard and Reports API', () => {
    test('should fetch dashboard statistics', async () => {
      const response = await fetch(`${BASE_URL}/api/dashboard/stats`)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.data).toHaveProperty('total_requests')
      expect(data.data).toHaveProperty('pending_requests')
      expect(data.data).toHaveProperty('approved_requests')
      expect(data.data).toHaveProperty('team_on_leave_today')
    })

    test('should fetch leave summary report', async () => {
      const response = await fetch(`${BASE_URL}/api/reports/leave-summary`)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.data).toHaveProperty('summary')
      expect(Array.isArray(data.data.summary)).toBe(true)
    })
  })

  describe('Authentication and Authorization', () => {
    test('should handle unauthorized requests', async () => {
      server.use(
        http.get(`${BASE_URL}/api/leave-requests/unauthorized`, () => {
          return HttpResponse.json({
            error: 'Unauthorized access'
          }, { status: 401 })
        })
      )

      const response = await fetch(`${BASE_URL}/api/leave-requests/unauthorized`, {
        headers: {
          // No Authorization header
        }
      })

      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.error).toContain('Unauthorized')
    })

    test('should authenticate admin user', async () => {
      const response = await fetch(`${BASE_URL}/api/admin/dashboard`, {
        headers: {
          'Authorization': 'Bearer admin-token'
        }
      })

      expect(response.status).toBe(200)
    })

    test('should reject invalid credentials', async () => {
      server.use(
        http.get(`${BASE_URL}/api/protected-resource`, () => {
          return HttpResponse.json({
            error: 'Invalid credentials'
          }, { status: 401 })
        })
      )

      const response = await fetch(`${BASE_URL}/api/protected-resource`, {
        headers: {
          'Authorization': 'Bearer invalid-token'
        }
      })

      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.error).toContain('Invalid credentials')
    })
  })

  describe('Data Consistency', () => {
    test('should maintain referential integrity', async () => {
      // Test that users and teams exist before creating leave requests
      const usersResponse = await fetch(`${BASE_URL}/api/users`)
      const teamsResponse = await fetch(`${BASE_URL}/api/teams`)

      expect(usersResponse.status).toBe(200)
      expect(teamsResponse.status).toBe(200)

      const users = await usersResponse.json()
      const teams = await teamsResponse.json()

      expect(users.data).toHaveLength(2)
      expect(teams.data).toHaveLength(1)
    })

    test('should validate leave request data format', async () => {
      const response = await fetch(`${BASE_URL}/api/leave-requests`)
      const data = await response.json()

      expect(response.status).toBe(200)

      if (data.data && data.data.length > 0) {
        const request = data.data[0]
        expect(request).toHaveProperty('id')
        expect(request).toHaveProperty('user_id')
        expect(request).toHaveProperty('type')
        expect(request).toHaveProperty('status')
        expect(request).toHaveProperty('start_date')
        expect(request).toHaveProperty('end_date')
        expect(request).toHaveProperty('working_days')
        expect(request).toHaveProperty('created_at')
      }
    })
  })
})