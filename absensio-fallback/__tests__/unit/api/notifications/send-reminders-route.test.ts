import { NextRequest } from 'next/server'
import { POST, GET } from '@/app/api/notifications/send-reminders/route'
import { createClient } from '@/lib/supabase/server'
import { EmailService } from '@/lib/email/email-service'

// Mock dependencies
jest.mock('@/lib/supabase/server')
jest.mock('@/lib/email/email-service')

const mockCreateClient = createClient as jest.MockedFunction<typeof createClient>
const mockEmailService = EmailService as jest.Mocked<typeof EmailService>

describe('/api/notifications/send-reminders', () => {
  let mockSupabase: any

  beforeEach(() => {
    jest.clearAllMocks()

    // Mock environment variable
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'

    // Mock Supabase client
    mockSupabase = {
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
    }
    mockCreateClient.mockResolvedValue(mockSupabase)

    // Mock EmailService methods
    mockEmailService.sendLeaveExpiryReminder = jest.fn().mockResolvedValue(undefined)
    mockEmailService.sendUpcomingLeaveNotification = jest.fn().mockResolvedValue(undefined)
  })

  afterEach(() => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
  })

  describe('POST /api/notifications/send-reminders', () => {
    it('should require authorization', async () => {
      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.error).toBe('Unauthorized')
    })

    it('should reject invalid authorization', async () => {
      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer wrong-key'
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data.error).toBe('Unauthorized')
    })

    it('should process expiry reminders successfully', async () => {
      const mockExpiringLeaves = [
        {
          id: '1',
          type: 'vacation',
          start_date: '2024-09-15',
          end_date: '2024-09-19',
          working_days: 5,
          status: 'approved',
          reason: 'Family vacation',
          profiles: {
            full_name: 'John Doe',
            email: 'john@example.com'
          }
        }
      ]

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'leave_requests') {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockImplementation((field: string, _value: any) => {
              if (field === 'status' && _value === 'approved') {
                return {
                  eq: jest.fn().mockImplementation((field2: string) => {
                    if (field2 === 'end_date') {
                      return Promise.resolve({
                        data: mockExpiringLeaves,
                        error: null
                      })
                    }
                    if (field2 === 'start_date') {
                      return Promise.resolve({
                        data: [],
                        error: null
                      })
                    }
                    return Promise.resolve({ data: [], error: null })
                  })
                }
              }
              return Promise.resolve({ data: [], error: null })
            })
          }
        }
        return mockSupabase
      })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer test-service-key'
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.expiryReminders).toBe(1)
      expect(mockEmailService.sendLeaveExpiryReminder).toHaveBeenCalledWith({
        id: '1',
        type: 'vacation',
        start_date: '2024-09-15',
        end_date: '2024-09-19',
        working_days: 5,
        status: 'approved',
        reason: 'Family vacation',
        user: {
          full_name: 'John Doe',
          email: 'john@example.com'
        }
      })
    })

    it('should process upcoming leave notifications successfully', async () => {
      const mockUpcomingLeaves = [
        {
          id: '2',
          type: 'sick',
          start_date: '2024-09-20',
          end_date: '2024-09-21',
          working_days: 2,
          status: 'approved',
          reason: 'Medical appointment',
          profiles: {
            full_name: 'Jane Smith',
            email: 'jane@example.com',
            team_id: 'team-1'
          }
        }
      ]

      const mockRecipients = [
        { email: 'admin@example.com', role: 'admin', team_id: null },
        { email: 'accountant@example.com', role: 'accountant', team_id: null },
        { email: 'team-lead@example.com', role: 'team_leader', team_id: 'team-1' }
      ]

      let callCount = 0
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'leave_requests') {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockImplementation((field: string, _value: any) => {
              if (field === 'status' && _value === 'approved') {
                return {
                  eq: jest.fn().mockImplementation((field2: string) => {
                    callCount++
                    if (field2 === 'end_date' && callCount === 1) {
                      return Promise.resolve({
                        data: [],
                        error: null
                      })
                    }
                    if (field2 === 'start_date' && callCount === 2) {
                      return Promise.resolve({
                        data: mockUpcomingLeaves,
                        error: null
                      })
                    }
                    return Promise.resolve({ data: [], error: null })
                  })
                }
              }
              return Promise.resolve({ data: [], error: null })
            })
          }
        }
        if (table === 'profiles') {
          return {
            select: jest.fn().mockReturnThis(),
            or: jest.fn().mockResolvedValue({
              data: mockRecipients,
              error: null
            })
          }
        }
        return mockSupabase
      })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer test-service-key'
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.upcomingLeaveNotifications).toBe(1)
      expect(mockEmailService.sendUpcomingLeaveNotification).toHaveBeenCalledWith(
        ['admin@example.com', 'accountant@example.com', 'team-lead@example.com'],
        {
          full_name: 'Jane Smith',
          email: 'jane@example.com'
        },
        {
          id: '2',
          type: 'sick',
          start_date: '2024-09-20',
          end_date: '2024-09-21',
          working_days: 2,
          status: 'approved',
          reason: 'Medical appointment',
          user: {
            full_name: 'Jane Smith',
            email: 'jane@example.com'
          }
        }
      )
    })

    it('should handle database errors gracefully', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'leave_requests') {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockImplementation((field: string, _value: any) => {
              if (field === 'status') {
                return {
                  eq: jest.fn().mockResolvedValue({
                    data: null,
                    error: { message: 'Database connection failed' }
                  })
                }
              }
              return Promise.resolve({ data: [], error: null })
            })
          }
        }
        return mockSupabase
      })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer test-service-key'
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.errors).toContain('Failed to fetch expiring leaves: Database connection failed')
    })

    it('should handle email service errors', async () => {
      const mockExpiringLeaves = [
        {
          id: '1',
          type: 'vacation',
          start_date: '2024-09-15',
          end_date: '2024-09-19',
          working_days: 5,
          status: 'approved',
          reason: 'Family vacation',
          profiles: {
            full_name: 'John Doe',
            email: 'john@example.com'
          }
        }
      ]

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'leave_requests') {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockImplementation((field: string, _value: any) => {
              if (field === 'status' && _value === 'approved') {
                return {
                  eq: jest.fn().mockImplementation((field2: string) => {
                    if (field2 === 'end_date') {
                      return Promise.resolve({
                        data: mockExpiringLeaves,
                        error: null
                      })
                    }
                    return Promise.resolve({ data: [], error: null })
                  })
                }
              }
              return Promise.resolve({ data: [], error: null })
            })
          }
        }
        return mockSupabase
      })

      // Mock email service to throw error
      mockEmailService.sendLeaveExpiryReminder.mockRejectedValue(new Error('Email service unavailable'))

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer test-service-key'
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.expiryReminders).toBe(0)
      expect(data.results.errors).toContain('Failed to send expiry reminder to john@example.com')
    })

    it('should handle unexpected errors', async () => {
      // Mock createClient to throw error
      mockCreateClient.mockRejectedValue(new Error('Supabase connection failed'))

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer test-service-key'
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.error).toBe('Internal server error')
      expect(data.details).toBe('Supabase connection failed')
    })
  })

  describe('GET /api/notifications/send-reminders', () => {
    it('should return status information', async () => {
      const response = await GET()
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.message).toBe('Email reminder endpoint is active. Use POST to trigger reminders.')
      expect(data.timestamp).toBeDefined()
      expect(new Date(data.timestamp)).toBeInstanceOf(Date)
    })
  })
})