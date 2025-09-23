/**
 * Tests for Notification and Email API Routes
 */

import { NextRequest } from 'next/server'

// Mock email service first
jest.mock('@/lib/email/email-service', () => ({
  sendEmail: jest.fn(() => Promise.resolve({ success: true, messageId: 'msg-123' })),
  sendBulkEmails: jest.fn(() => Promise.resolve({
    success: true,
    sent: 5,
    failed: 0
  })),
  EmailTemplates: {
    LEAVE_APPROVED: 'leave_approved',
    LEAVE_REJECTED: 'leave_rejected',
    LEAVE_REMINDER: 'leave_reminder',
    PENDING_APPROVAL: 'pending_approval'
  }
}))

// Mock Supabase
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve({
    auth: {
      getUser: jest.fn(() => Promise.resolve({
        data: {
          user: {
            id: 'admin-123',
            email: 'admin@example.com',
            user_metadata: { role: 'admin' }
          }
        },
        error: null
      }))
    },
    from: jest.fn((table: string) => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      lte: jest.fn().mockReturnThis(),
      in: jest.fn(() => Promise.resolve({
        data: [
          {
            id: 'req-1',
            user_id: 'user-1',
            user: { email: 'user1@example.com', full_name: 'User One' },
            status: 'pending',
            created_at: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
          },
          {
            id: 'req-2',
            user_id: 'user-2',
            user: { email: 'user2@example.com', full_name: 'User Two' },
            status: 'pending',
            created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString()
          }
        ],
        error: null
      }))
    }))
  }))
}))

// Import routes after mocks
import { POST as sendReminders } from '@/app/api/notifications/send-reminders/route'
import { POST as testEmail } from '@/app/api/test-email/route'

// Get mock references
const mockSendEmail = jest.mocked(require('@/lib/email/email-service').sendEmail)
const mockSendBulkEmails = jest.mocked(require('@/lib/email/email-service').sendBulkEmails)

describe('Notification API Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('POST /api/notifications/send-reminders', () => {
    test('should send reminders for pending requests', async () => {
      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        body: JSON.stringify({
          type: 'pending_approval',
          daysThreshold: 3
        })
      })

      const response = await sendReminders(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success', true)
      expect(data).toHaveProperty('sent')
      expect(data.sent).toBeGreaterThan(0)
    })

    test('should require admin role', async () => {
      const { createClient } = require('@/lib/supabase/server')
      createClient.mockResolvedValueOnce({
        auth: {
          getUser: jest.fn(() => Promise.resolve({
            data: {
              user: {
                id: 'user-456',
                email: 'employee@example.com',
                user_metadata: { role: 'employee' }
              }
            },
            error: null
          }))
        }
      })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST'
      })

      const response = await sendReminders(request)
      expect(response.status).toBe(403)
    })

    test('should filter by days threshold', async () => {
      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        body: JSON.stringify({
          type: 'pending_approval',
          daysThreshold: 7
        })
      })

      await sendReminders(request)

      expect(mockSendBulkEmails).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            to: 'user1@example.com'
          })
        ])
      )
    })

    test('should send leave balance reminders', async () => {
      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        body: JSON.stringify({
          type: 'leave_balance',
          minBalance: 20
        })
      })

      const response = await sendReminders(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(mockSendBulkEmails).toHaveBeenCalled()
    })

    test('should send upcoming leave reminders', async () => {
      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        body: JSON.stringify({
          type: 'upcoming_leave',
          daysAhead: 7
        })
      })

      const response = await sendReminders(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success')
    })

    test('should handle email sending failures', async () => {
      mockSendBulkEmails.mockResolvedValueOnce({
        success: false,
        sent: 0,
        failed: 2,
        errors: ['Email service unavailable']
      })

      const request = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        body: JSON.stringify({
          type: 'pending_approval'
        })
      })

      const response = await sendReminders(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data).toHaveProperty('error')
    })
  })

  describe('POST /api/test-email', () => {
    test('should send test email to specified address', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({
          to: 'test@example.com',
          subject: 'Test Email',
          template: 'test'
        })
      })

      const response = await testEmail(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success', true)
      expect(data).toHaveProperty('messageId')
      expect(mockSendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'test@example.com',
          subject: 'Test Email'
        })
      )
    })

    test('should require admin role for test emails', async () => {
      const { createClient } = require('@/lib/supabase/server')
      createClient.mockResolvedValueOnce({
        auth: {
          getUser: jest.fn(() => Promise.resolve({
            data: {
              user: {
                id: 'user-789',
                email: 'user@example.com',
                user_metadata: { role: 'employee' }
              }
            },
            error: null
          }))
        }
      })

      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({
          to: 'test@example.com'
        })
      })

      const response = await testEmail(request)
      expect(response.status).toBe(403)
    })

    test('should validate email format', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({
          to: 'invalid-email',
          subject: 'Test'
        })
      })

      const response = await testEmail(request)
      expect(response.status).toBe(400)
    })

    test('should use default subject if not provided', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({
          to: 'test@example.com'
        })
      })

      const response = await testEmail(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(mockSendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining('Test')
        })
      )
    })

    test('should handle email service errors', async () => {
      mockSendEmail.mockRejectedValueOnce(new Error('SMTP connection failed'))

      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({
          to: 'test@example.com'
        })
      })

      const response = await testEmail(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data).toHaveProperty('error')
    })

    test('should support different email templates', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({
          to: 'test@example.com',
          template: 'leave_approved',
          data: {
            userName: 'John Doe',
            leaveType: 'Annual',
            startDate: '2024-03-15',
            endDate: '2024-03-20'
          }
        })
      })

      const response = await testEmail(request)

      expect(response.status).toBe(200)
      expect(mockSendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          template: 'leave_approved',
          data: expect.objectContaining({
            userName: 'John Doe'
          })
        })
      )
    })
  })
})