import { POST } from '@/app/api/leave-requests/[id]/approve/route'
import { NextRequest } from 'next/server'

// Mock EmailService
jest.mock('@/lib/email/email-service', () => ({
  EmailService: {
    sendLeaveApprovalNotification: jest.fn(() => Promise.resolve({ success: true }))
  }
}))

// Mock working days calculation
jest.mock('@/lib/utils/working-days', () => ({
  calculateWorkingDays: jest.fn((start, end) => 5) // Mock 5 working days
}))

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: jest.fn()
  },
  from: jest.fn(() => ({
    select: jest.fn(() => ({
      eq: jest.fn(() => ({
        single: jest.fn()
      }))
    })),
    update: jest.fn(() => ({
      eq: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn()
        }))
      }))
    }))
  }))
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(mockSupabase))
}))

// Mock console methods
console.error = jest.fn()

describe('/api/leave-requests/[id]/approve', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('POST', () => {
    test('should approve leave request successfully', async () => {
      // Mock authenticated user
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id', email: 'admin@example.com' } },
        error: null
      })

      // Mock user profile (admin)
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'admin', team_id: 'team-1' },
              error: null
            }))
          }))
        }))
      })

      // Mock leave request data
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                id: 'leave-request-id',
                user_id: 'employee-id',
                type: 'paid',
                start_date: '2024-01-15',
                end_date: '2024-01-19',
                status: 'pending',
                reason: 'Family vacation',
                profiles: {
                  team_id: 'team-1',
                  full_name: 'John Doe',
                  email: 'john@example.com',
                  annual_leave_days: 25,
                  used_leave_days: 10
                }
              },
              error: null
            }))
          }))
        }))
      })

      // Mock balance update
      mockSupabase.from.mockReturnValueOnce({
        update: jest.fn(() => ({
          eq: jest.fn(() => Promise.resolve({
            data: {},
            error: null
          }))
        }))
      })

      // Mock approver info
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { full_name: 'Admin User', email: 'admin@example.com' },
              error: null
            }))
          }))
        }))
      })

      // Mock leave request update
      mockSupabase.from.mockReturnValueOnce({
        update: jest.fn(() => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn(() => Promise.resolve({
                data: {
                  id: 'leave-request-id',
                  type: 'paid',
                  start_date: '2024-01-15',
                  end_date: '2024-01-19',
                  status: 'approved',
                  reason: 'Family vacation',
                  profiles: {
                    full_name: 'John Doe',
                    email: 'john@example.com'
                  }
                },
                error: null
              }))
            }))
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.message).toBe('Leave request approved successfully')
      expect(responseData.data).toBeDefined()
    })

    test('should return 401 for unauthenticated user', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Unauthorized' }
      })

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(401)

      const responseData = await response.json()
      expect(responseData.error).toBe('Unauthorized')
    })

    test('should return 404 for non-existent leave request', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: null,
              error: { message: 'Leave request not found' }
            }))
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-requests/invalid-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'invalid-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(404)

      const responseData = await response.json()
      expect(responseData.error).toBe('Leave request not found')
    })

    test('should return 400 for already approved request', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                id: 'leave-request-id',
                status: 'approved',
                type: 'paid'
              },
              error: null
            }))
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(400)

      const responseData = await response.json()
      expect(responseData.error).toBe('Only pending requests can be approved')
    })

    test('should return 400 for sick leave (auto-approved)', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                id: 'leave-request-id',
                status: 'pending',
                type: 'sick'
              },
              error: null
            }))
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(400)

      const responseData = await response.json()
      expect(responseData.error).toBe('Sick leaves are automatically approved and do not require manual approval')
    })

    test('should return 403 for insufficient permissions', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'regular-user-id' } },
        error: null
      })

      // Mock leave request
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                id: 'leave-request-id',
                status: 'pending',
                type: 'paid',
                profiles: { team_id: 'team-1' }
              },
              error: null
            }))
          }))
        }))
      })

      // Mock user profile (regular employee)
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'employee', team_id: 'team-2' },
              error: null
            }))
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(403)

      const responseData = await response.json()
      expect(responseData.error).toBe('Insufficient permissions to approve this request')
    })

    test('should return 400 for insufficient leave days', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      // Mock user profile (admin)
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'admin', team_id: 'team-1' },
              error: null
            }))
          }))
        }))
      })

      // Mock leave request with insufficient days
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                id: 'leave-request-id',
                user_id: 'employee-id',
                type: 'paid',
                start_date: '2024-01-15',
                end_date: '2024-01-19',
                status: 'pending',
                profiles: {
                  team_id: 'team-1',
                  annual_leave_days: 25,
                  used_leave_days: 22 // Only 3 days available, but requesting 5
                }
              },
              error: null
            }))
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(400)

      const responseData = await response.json()
      expect(responseData.error).toContain('Employee has insufficient leave days')
    })

    test('should handle team leader permissions correctly', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'team-leader-id' } },
        error: null
      })

      // Mock user profile (team leader)
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { role: 'team_leader', team_id: 'team-1' },
              error: null
            }))
          }))
        }))
      })

      // Mock leave request from same team
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: {
                id: 'leave-request-id',
                user_id: 'employee-id',
                type: 'unpaid',
                start_date: '2024-01-15',
                end_date: '2024-01-19',
                status: 'pending',
                profiles: {
                  team_id: 'team-1',
                  full_name: 'John Doe',
                  email: 'john@example.com'
                }
              },
              error: null
            }))
          }))
        }))
      })

      // Mock approver info
      mockSupabase.from.mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { full_name: 'Team Leader', email: 'leader@example.com' },
              error: null
            }))
          }))
        }))
      })

      // Mock leave request update
      mockSupabase.from.mockReturnValueOnce({
        update: jest.fn(() => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn(() => Promise.resolve({
                data: {
                  id: 'leave-request-id',
                  type: 'unpaid',
                  start_date: '2024-01-15',
                  end_date: '2024-01-19',
                  status: 'approved',
                  profiles: {
                    full_name: 'John Doe',
                    email: 'john@example.com'
                  }
                },
                error: null
              }))
            }))
          }))
        }))
      })

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(200)

      const responseData = await response.json()
      expect(responseData.message).toBe('Leave request approved successfully')
    })

    test('should handle email notification failure gracefully', async () => {
      const { EmailService } = require('@/lib/email/email-service')
      EmailService.sendLeaveApprovalNotification.mockRejectedValue(new Error('Email service down'))

      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'admin-user-id' } },
        error: null
      })

      // Mock successful approval flow
      mockSupabase.from
        .mockReturnValueOnce({
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(() => Promise.resolve({
                data: { role: 'admin', team_id: 'team-1' },
                error: null
              }))
            }))
          }))
        })
        .mockReturnValueOnce({
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(() => Promise.resolve({
                data: {
                  id: 'leave-request-id',
                  type: 'unpaid',
                  status: 'pending',
                  profiles: { team_id: 'team-1' }
                },
                error: null
              }))
            }))
          }))
        })
        .mockReturnValueOnce({
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(() => Promise.resolve({
                data: { full_name: 'Admin', email: 'admin@example.com' },
                error: null
              }))
            }))
          }))
        })
        .mockReturnValueOnce({
          update: jest.fn(() => ({
            eq: jest.fn(() => ({
              select: jest.fn(() => ({
                single: jest.fn(() => Promise.resolve({
                  data: {
                    id: 'leave-request-id',
                    type: 'unpaid',
                    profiles: { full_name: 'John', email: 'john@example.com' }
                  },
                  error: null
                }))
              }))
            }))
          }))
        })

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      // Should still succeed despite email failure
      expect(response.status).toBe(200)
      expect(console.error).toHaveBeenCalledWith('Error sending approval notification email:', expect.any(Error))
    })

    test('should handle unexpected errors', async () => {
      mockSupabase.auth.getUser.mockRejectedValue(new Error('Database connection failed'))

      const request = new NextRequest('http://localhost/api/leave-requests/leave-request-id/approve', {
        method: 'POST'
      })

      const params = Promise.resolve({ id: 'leave-request-id' })
      const response = await POST(request, { params })

      expect(response.status).toBe(500)

      const responseData = await response.json()
      expect(responseData.error).toBe('Internal server error')
      expect(console.error).toHaveBeenCalledWith('Error approving leave request:', expect.any(Error))
    })
  })
})