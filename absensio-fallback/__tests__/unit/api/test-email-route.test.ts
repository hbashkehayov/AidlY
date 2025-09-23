/**
 * Comprehensive Tests for Test Email API Route
 * Tests the API route at src/app/api/test-email/route.ts
 */

import { NextRequest } from 'next/server'

// Mock the Supabase client
const mockSupabaseClient = {
  auth: {
    getUser: jest.fn(() => Promise.resolve({
      data: { user: { id: 'admin-123', email: 'admin@example.com' } },
      error: null
    }))
  },
  from: jest.fn((table: string) => ({
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn(() => Promise.resolve({
      data: {
        id: 'admin-123',
        role: 'admin',
        email: 'admin@example.com',
        full_name: 'Admin User'
      },
      error: null
    }))
  }))
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(mockSupabaseClient))
}))

// Mock Email Service will be defined in the jest.mock call below

jest.mock('@/lib/email/email-service', () => ({
  EmailService: {
    sendLeaveApprovalNotification: jest.fn(() => Promise.resolve({
      success: true,
      messageId: 'test-approval-123'
    })),
    sendLeaveRejectionNotification: jest.fn(() => Promise.resolve({
      success: true,
      messageId: 'test-rejection-123'
    })),
    sendLeaveExpiryReminder: jest.fn(() => Promise.resolve({
      success: true,
      messageId: 'test-expiry-123'
    })),
    sendUpcomingLeaveNotification: jest.fn(() => Promise.resolve({
      success: true,
      messageId: 'test-upcoming-123'
    }))
  }
}))

// Import route handlers
import { GET, POST } from '@/app/api/test-email/route'

describe('Test Email API Route', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('GET /api/test-email', () => {
    test('should return endpoint information', async () => {
      const response = await GET()
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('message', 'Email testing endpoint')
      expect(data).toHaveProperty('availableTests')
      expect(data).toHaveProperty('usage')
      expect(data.availableTests).toContain('approval')
      expect(data.availableTests).toContain('rejection')
      expect(data.availableTests).toContain('expiry')
      expect(data.availableTests).toContain('upcoming')
    })
  })

  describe('POST /api/test-email - Authentication', () => {
    test('should require authentication', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValueOnce({
        data: { user: null },
        error: new Error('Not authenticated')
      })

      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' })
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(401)
      expect(data).toHaveProperty('error', 'Unauthorized')
    })

    test('should require admin role', async () => {
      mockSupabaseClient.from().single.mockResolvedValueOnce({
        data: {
          id: 'user-123',
          role: 'employee',
          email: 'employee@example.com',
          full_name: 'Regular Employee'
        },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' })
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(403)
      expect(data).toHaveProperty('error', 'Admin access required')
    })
  })

  describe('POST /api/test-email - Email Types', () => {
    test('should send test approval email', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' })
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success', true)
      expect(data).toHaveProperty('message', 'Test approval email sent successfully')
      expect(require('@/lib/email/email-service').EmailService.sendLeaveApprovalNotification).toHaveBeenCalled()
    })

    test('should send test rejection email', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'rejection' })
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.message).toContain('rejection')
      expect(mockEmailService.sendLeaveRejectionNotification).toHaveBeenCalled()
    })

    test('should send test expiry email', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'expiry' })
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.message).toContain('expiry')
      expect(mockEmailService.sendLeaveExpiryReminder).toHaveBeenCalled()
    })

    test('should send test upcoming email', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'upcoming' })
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data.message).toContain('upcoming')
      expect(mockEmailService.sendUpcomingLeaveNotification).toHaveBeenCalled()
    })
  })

  describe('POST /api/test-email - Error Handling', () => {
    test('should return error for invalid test type', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'invalid' })
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data).toHaveProperty('error', 'Invalid test type')
    })

    test('should handle email service failure', async () => {
      mockEmailService.sendLeaveApprovalNotification.mockRejectedValue(
        new Error('Email service unavailable')
      )

      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' })
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(500)
      expect(data).toHaveProperty('error', 'Failed to send test email')
      expect(data).toHaveProperty('details', 'Email service unavailable')
    })
  })
})