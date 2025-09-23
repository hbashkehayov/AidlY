/**
 * Test Suite: /api/notifications/send-reminders
 * Coverage: Notification reminder service for leave expiry and upcoming leaves
 */

import { NextRequest } from 'next/server'
import { POST } from '@/app/api/notifications/send-reminders/route'

// Mock Supabase before importing route
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn()
}))

// Mock Resend client
jest.mock('@/lib/email/resend-client', () => ({
  resend: {
    emails: {
      send: jest.fn().mockResolvedValue({ id: 'email-123' })
    }
  },
  FROM_EMAIL: 'test@example.com'
}))

// Mock EmailService
jest.mock('@/lib/email/email-service', () => ({
  EmailService: {
    sendLeaveExpiryReminder: jest.fn().mockResolvedValue({ messageId: 'expiry-123' }),
    sendUpcomingLeaveNotification: jest.fn().mockResolvedValue({ messageId: 'upcoming-123' })
  }
}))

describe('/api/notifications/send-reminders', () => {
  let mockSupabaseClient: any
  const mockServiceRoleKey = 'test-service-role-key'

  beforeAll(() => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = mockServiceRoleKey
  })

  beforeEach(() => {
    jest.clearAllMocks()

    // Setup mock Supabase client
    mockSupabaseClient = {
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      lte: jest.fn().mockReturnThis()
    }

    const { createClient } = require('@/lib/supabase/server')
    createClient.mockResolvedValue(mockSupabaseClient)
  })

  describe('Authentication', () => {
    test('should reject requests without authorization header', async () => {
      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST'
      })

      const response = await POST(request)

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toBe('Unauthorized')
    })

    test('should reject requests with invalid service role key', async () => {
      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer invalid-key'
        }
      })

      const response = await POST(request)

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toBe('Unauthorized')
    })

    test('should accept requests with valid service role key', async () => {
      mockSupabaseClient.eq.mockResolvedValue({
        data: [],
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const response = await POST(request)

      expect(response.status).toBe(200)
    })
  })

  describe('Leave Expiry Reminders', () => {
    test('should send reminders for leaves expiring tomorrow', async () => {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)

      const mockExpiringLeaves = [
        {
          id: 'leave-1',
          type: 'paid',
          start_date: '2024-01-01',
          end_date: tomorrow.toISOString().split('T')[0],
          working_days: 5,
          status: 'approved',
          reason: 'Vacation',
          profiles: {
            full_name: 'John Doe',
            email: 'john@example.com'
          }
        },
        {
          id: 'leave-2',
          type: 'sick',
          start_date: '2024-01-10',
          end_date: tomorrow.toISOString().split('T')[0],
          working_days: 3,
          status: 'approved',
          reason: 'Medical',
          profiles: {
            full_name: 'Jane Smith',
            email: 'jane@example.com'
          }
        }
      ]

      mockSupabaseClient.eq
        .mockResolvedValueOnce({ data: mockExpiringLeaves, error: null }) // expiring leaves
        .mockResolvedValueOnce({ data: [], error: null }) // upcoming leaves

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.expiryReminders).toBe(2)

      const { EmailService } = require('@/lib/email/email-service')
      expect(EmailService.sendLeaveExpiryReminder).toHaveBeenCalledTimes(2)
    })

    test('should handle errors when fetching expiring leaves', async () => {
      mockSupabaseClient.eq
        .mockResolvedValueOnce({
          data: null,
          error: { message: 'Database connection error' }
        })
        .mockResolvedValueOnce({ data: [], error: null })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.errors).toContain('Failed to fetch expiring leaves: Database connection error')
    })

    test('should continue processing if email sending fails', async () => {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)

      const mockExpiringLeaves = [
        {
          id: 'leave-1',
          type: 'paid',
          start_date: '2024-01-01',
          end_date: tomorrow.toISOString().split('T')[0],
          working_days: 5,
          status: 'approved',
          profiles: {
            full_name: 'John Doe',
            email: 'john@example.com'
          }
        }
      ]

      mockSupabaseClient.eq
        .mockResolvedValueOnce({ data: mockExpiringLeaves, error: null })
        .mockResolvedValueOnce({ data: [], error: null })

      const { EmailService } = require('@/lib/email/email-service')
      EmailService.sendLeaveExpiryReminder.mockRejectedValueOnce(new Error('Email service down'))

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.errors).toHaveLength(1)
      expect(data.results.errors[0]).toContain('Failed to send expiry reminder')
    })
  })

  describe('Upcoming Leave Notifications', () => {
    test('should send notifications for leaves starting in 2 days', async () => {
      const twoDaysLater = new Date()
      twoDaysLater.setDate(twoDaysLater.getDate() + 2)

      const mockUpcomingLeaves = [
        {
          id: 'leave-3',
          type: 'paid',
          start_date: twoDaysLater.toISOString().split('T')[0],
          end_date: '2024-12-31',
          working_days: 10,
          status: 'approved',
          reason: 'Holiday',
          profiles: {
            full_name: 'Bob Wilson',
            email: 'bob@example.com'
          }
        }
      ]

      mockSupabaseClient.eq
        .mockResolvedValueOnce({ data: [], error: null }) // expiring leaves
        .mockResolvedValueOnce({ data: mockUpcomingLeaves, error: null }) // upcoming leaves

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.upcomingLeaveNotifications).toBe(1)

      const { EmailService } = require('@/lib/email/email-service')
      expect(EmailService.sendUpcomingLeaveNotification).toHaveBeenCalledTimes(1)
      expect(EmailService.sendUpcomingLeaveNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'leave-3',
          type: 'paid'
        })
      )
    })

    test('should handle mixed success and failure scenarios', async () => {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)
      const twoDaysLater = new Date()
      twoDaysLater.setDate(twoDaysLater.getDate() + 2)

      const mockExpiringLeaves = [
        {
          id: 'leave-1',
          type: 'paid',
          start_date: '2024-01-01',
          end_date: tomorrow.toISOString().split('T')[0],
          working_days: 5,
          status: 'approved',
          profiles: {
            full_name: 'John Doe',
            email: 'john@example.com'
          }
        }
      ]

      const mockUpcomingLeaves = [
        {
          id: 'leave-2',
          type: 'sick',
          start_date: twoDaysLater.toISOString().split('T')[0],
          end_date: '2024-12-31',
          working_days: 3,
          status: 'approved',
          profiles: {
            full_name: 'Jane Smith',
            email: 'jane@example.com'
          }
        }
      ]

      mockSupabaseClient.eq
        .mockResolvedValueOnce({ data: mockExpiringLeaves, error: null })
        .mockResolvedValueOnce({ data: mockUpcomingLeaves, error: null })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.expiryReminders).toBe(1)
      expect(data.results.upcomingLeaveNotifications).toBe(1)
      expect(data.results.errors).toHaveLength(0)
    })
  })

  describe('Error Handling', () => {
    test('should handle unexpected errors gracefully', async () => {
      const { createClient } = require('@/lib/supabase/server')
      createClient.mockRejectedValueOnce(new Error('Supabase initialization failed'))

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data.error).toBe('Failed to send reminders')
    })

    test('should return empty results when no notifications to send', async () => {
      mockSupabaseClient.eq
        .mockResolvedValueOnce({ data: [], error: null }) // no expiring leaves
        .mockResolvedValueOnce({ data: [], error: null }) // no upcoming leaves

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.success).toBe(true)
      expect(data.results.expiryReminders).toBe(0)
      expect(data.results.upcomingLeaveNotifications).toBe(0)
      expect(data.results.errors).toHaveLength(0)
    })
  })

  describe('Date Calculations', () => {
    test('should correctly calculate tomorrow and two days later dates', async () => {
      const mockDate = new Date('2024-06-15T12:00:00Z')
      jest.useFakeTimers()
      jest.setSystemTime(mockDate)

      mockSupabaseClient.eq
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: [], error: null })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      await POST(request)

      // Check that queries were made with correct dates
      expect(mockSupabaseClient.eq).toHaveBeenCalledWith('end_date', '2024-06-16')
      expect(mockSupabaseClient.eq).toHaveBeenCalledWith('start_date', '2024-06-17')

      jest.useRealTimers()
    })
  })

  describe('Performance', () => {
    test('should handle large batches of notifications efficiently', async () => {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)

      // Create 100 mock leaves
      const mockExpiringLeaves = Array.from({ length: 100 }, (_, i) => ({
        id: `leave-${i}`,
        type: 'paid',
        start_date: '2024-01-01',
        end_date: tomorrow.toISOString().split('T')[0],
        working_days: 5,
        status: 'approved',
        profiles: {
          full_name: `User ${i}`,
          email: `user${i}@example.com`
        }
      }))

      mockSupabaseClient.eq
        .mockResolvedValueOnce({ data: mockExpiringLeaves, error: null })
        .mockResolvedValueOnce({ data: [], error: null })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const startTime = Date.now()
      const response = await POST(request)
      const endTime = Date.now()
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.results.expiryReminders).toBe(100)
      expect(endTime - startTime).toBeLessThan(5000) // Should complete within 5 seconds
    })
  })
})