/**
 * Working API Routes Tests for Coverage
 */

import { NextRequest, NextResponse } from 'next/server'

// Mock environment
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: jest.fn(() => Promise.resolve({
      data: {
        user: {
          id: 'user-123',
          email: 'admin@example.com',
          user_metadata: { role: 'admin' }
        }
      },
      error: null
    }))
  },
  from: jest.fn(() => ({
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn(() => Promise.resolve({
      data: {
        id: 'user-123',
        role: 'admin',
        email: 'admin@example.com',
        full_name: 'Admin User'
      },
      error: null
    })),
    update: jest.fn(() => Promise.resolve({
      data: { id: 'req-123', status: 'approved' },
      error: null
    })),
    insert: jest.fn(() => Promise.resolve({
      data: { id: 'audit-123' },
      error: null
    }))
  }))
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(mockSupabase))
}))

// Mock email service
jest.mock('@/lib/email/email-service', () => ({
  EmailService: {
    sendLeaveApprovalNotification: jest.fn(() => Promise.resolve({ success: true })),
    sendLeaveRejectionNotification: jest.fn(() => Promise.resolve({ success: true })),
    sendLeaveExpiryReminder: jest.fn(() => Promise.resolve({ success: true })),
    sendUpcomingLeaveNotification: jest.fn(() => Promise.resolve({ success: true }))
  }
}))

// Mock global fetch for edge functions
global.fetch = jest.fn(() => Promise.resolve({
  ok: true,
  status: 200,
  json: () => Promise.resolve({
    success: true,
    currentYear: 2024,
    resetCount: 1
  })
}))

// Import after mocks
import { GET as testEmailGET, POST as testEmailPOST } from '@/app/api/test-email/route'
import { GET as edgeResetGET, POST as edgeResetPOST } from '@/app/api/leave-balance/edge-reset/route'

describe('API Routes - Working Coverage Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    // Reset NextResponse mock
    ;(NextResponse.json as jest.Mock).mockClear()
  })

  describe('GET /api/test-email', () => {
    test('should return endpoint information', async () => {
      await testEmailGET()

      expect(NextResponse.json).toHaveBeenCalledWith({
        message: 'Email testing endpoint',
        availableTests: ['approval', 'rejection', 'expiry', 'upcoming'],
        usage: 'POST with { testType: "approval|rejection|expiry|upcoming" }'
      })
    })
  })

  describe('POST /api/test-email', () => {
    test('should send test approval email', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' }),
        headers: { 'content-type': 'application/json' }
      })

      await testEmailPOST(request)

      expect(NextResponse.json).toHaveBeenCalledWith({
        success: true,
        message: 'Test approval email sent successfully',
        result: { success: true },
        sentTo: 'admin@example.com'
      })
    })

    test('should handle unauthorized access', async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: { user: null },
        error: new Error('Not authenticated')
      })

      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' }),
        headers: { 'content-type': 'application/json' }
      })

      await testEmailPOST(request)

      expect(NextResponse.json).toHaveBeenCalledWith(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    })

    test('should handle invalid test type', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'invalid' }),
        headers: { 'content-type': 'application/json' }
      })

      await testEmailPOST(request)

      expect(NextResponse.json).toHaveBeenCalledWith(
        { error: 'Invalid test type' },
        { status: 400 }
      )
    })
  })

  describe('GET /api/leave-balance/edge-reset', () => {
    test('should call edge function', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset')

      await edgeResetGET(request)

      expect(global.fetch).toHaveBeenCalledWith(
        'https://test.supabase.co/functions/v1/yearly-leave-reset?action=check',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-anon-key'
          })
        })
      )

      expect(NextResponse.json).toHaveBeenCalledWith({
        success: true,
        currentYear: 2024,
        resetCount: 1
      })
    })
  })

  describe('POST /api/leave-balance/edge-reset', () => {
    test('should perform reset for admin', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset', {
        method: 'POST',
        body: JSON.stringify({ carryForwardDays: 5 }),
        headers: { 'content-type': 'application/json' }
      })

      await edgeResetPOST(request)

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('action=reset'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-service-key'
          })
        })
      )

      expect(NextResponse.json).toHaveBeenCalledWith({
        success: true,
        currentYear: 2024,
        resetCount: 1
      })
    })

    test('should handle unauthorized access', async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: { user: null },
        error: new Error('Not authenticated')
      })

      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset', {
        method: 'POST',
        body: JSON.stringify({}),
        headers: { 'content-type': 'application/json' }
      })

      await edgeResetPOST(request)

      expect(NextResponse.json).toHaveBeenCalledWith(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    })
  })

  describe('Error Handling', () => {
    test('should handle network errors in edge reset', async () => {
      ;(global.fetch as jest.Mock).mockRejectedValue(new Error('Network error'))

      const request = new NextRequest('http://localhost:3000/api/leave-balance/edge-reset')

      await edgeResetGET(request)

      expect(NextResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Failed to check yearly reset status',
          details: 'Network error'
        }),
        { status: 500 }
      )
    })

    test('should handle email service errors', async () => {
      const mockEmailService = require('@/lib/email/email-service').EmailService
      mockEmailService.sendLeaveApprovalNotification.mockRejectedValue(
        new Error('Email service down')
      )

      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' }),
        headers: { 'content-type': 'application/json' }
      })

      await testEmailPOST(request)

      expect(NextResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Failed to send test email',
          details: 'Email service down'
        }),
        { status: 500 }
      )
    })
  })

  describe('Authentication & Authorization', () => {
    test('should check user profile for admin access', async () => {
      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' }),
        headers: { 'content-type': 'application/json' }
      })

      await testEmailPOST(request)

      expect(mockSupabase.auth.getUser).toHaveBeenCalled()
      expect(mockSupabase.from).toHaveBeenCalledWith('profiles')
    })

    test('should restrict non-admin users', async () => {
      mockSupabase.from().single.mockResolvedValueOnce({
        data: { id: 'user-123', role: 'employee' },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/test-email', {
        method: 'POST',
        body: JSON.stringify({ testType: 'approval' }),
        headers: { 'content-type': 'application/json' }
      })

      await testEmailPOST(request)

      expect(NextResponse.json).toHaveBeenCalledWith(
        { error: 'Admin access required' },
        { status: 403 }
      )
    })
  })
})