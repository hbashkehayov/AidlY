/**
 * Tests for Leave Requests API Routes
 */

import { NextRequest, NextResponse } from 'next/server'

// Mock Supabase first
const mockSupabase = {
  auth: {
    getUser: jest.fn(() => Promise.resolve({
      data: {
        user: {
          id: 'user-123',
          email: 'test@example.com',
          user_metadata: { role: 'team_lead' }
        }
      },
      error: null
    }))
  },
  from: jest.fn((table: string) => ({
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn(() => Promise.resolve({
      data: {
        id: 'req-123',
        user_id: 'user-456',
        status: 'pending',
        type: 'paid',
        start_date: '2024-03-15',
        end_date: '2024-03-20',
        working_days: 5
      },
      error: null
    })),
    update: jest.fn().mockReturnThis(),
    insert: jest.fn(() => Promise.resolve({
      data: { id: 'new-req-123' },
      error: null
    })),
    delete: jest.fn(() => Promise.resolve({
      data: null,
      error: null
    }))
  })),
  storage: {
    from: jest.fn(() => ({
      upload: jest.fn(() => Promise.resolve({
        data: { path: 'uploads/test.pdf' },
        error: null
      })),
      getPublicUrl: jest.fn(() => ({
        data: { publicUrl: 'https://storage.example.com/uploads/test.pdf' }
      }))
    }))
  }
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(mockSupabase))
}))

// Mock email service
jest.mock('@/lib/email/email-service', () => ({
  EmailService: {
    sendLeaveApprovalNotification: jest.fn(() => Promise.resolve({ success: true })),
    sendLeaveRejectionNotification: jest.fn(() => Promise.resolve({ success: true }))
  }
}))

// Import route handlers after mocks
import { POST as approveRequest } from '@/app/api/leave-requests/[id]/approve/route'
import { POST as rejectRequest } from '@/app/api/leave-requests/[id]/reject/route'
import { DELETE as cancelRequest } from '@/app/api/leave-requests/[id]/cancel/route'
import { POST as uploadFile } from '@/app/api/leave-requests/upload/route'

describe('Leave Requests API Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('POST /api/leave-requests/[id]/approve', () => {
    test('should approve a pending leave request', async () => {
      // Make sure the default user has proper permissions
      mockSupabase.from().select().eq().single.mockResolvedValueOnce({
        data: {
          id: 'user-123',
          role: 'admin', // Admin role can approve
          full_name: 'Admin User',
          email: 'admin@example.com'
        },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/approve', {
        method: 'POST',
        body: JSON.stringify({
          comment: 'Approved for vacation'
        }),
        headers: { 'content-type': 'application/json' }
      })

      await approveRequest(request, { params: { id: 'req-123' } })

      expect(NextResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            status: 'approved'
          })
        }),
        { status: 200 }
      )
    })

    test('should require team lead or admin role', async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: {
          user: {
            id: 'user-789',
            email: 'employee@example.com',
            user_metadata: { role: 'employee' }
          }
        },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/approve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' }
      })

      await approveRequest(request, { params: { id: 'req-123' } })

      expect(NextResponse.json).toHaveBeenCalledWith(
        { error: 'Unauthorized' },
        { status: 403 }
      )
    })

    test('should not approve already approved request', async () => {
      mockSupabase.from().single.mockResolvedValueOnce({
        data: {
          id: 'req-123',
          status: 'approved'
        },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/approve', {
        method: 'POST'
      })

      const response = await approveRequest(request, { params: { id: 'req-123' } })
      expect(response.status).toBe(400)
    })

    test('should send notification email on approval', async () => {
      const { sendEmail } = require('@/lib/email/email-service')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/approve', {
        method: 'POST'
      })

      await approveRequest(request, { params: { id: 'req-123' } })

      expect(sendEmail).toHaveBeenCalled()
    })
  })

  describe('POST /api/leave-requests/[id]/reject', () => {
    test('should reject a pending leave request with reason', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/reject', {
        method: 'POST',
        body: JSON.stringify({
          reason: 'Team capacity constraints',
          comment: 'Please resubmit for next month'
        })
      })

      const response = await rejectRequest(request, { params: { id: 'req-123' } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success', true)
      expect(data.data).toHaveProperty('status', 'rejected')
      expect(data.data).toHaveProperty('rejection_reason')
    })

    test('should require rejection reason', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/reject', {
        method: 'POST',
        body: JSON.stringify({})
      })

      const response = await rejectRequest(request, { params: { id: 'req-123' } })
      expect(response.status).toBe(400)
    })

    test('should validate minimum reason length', async () => {
      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/reject', {
        method: 'POST',
        body: JSON.stringify({
          reason: 'No'
        })
      })

      const response = await rejectRequest(request, { params: { id: 'req-123' } })
      expect(response.status).toBe(400)
    })
  })

  describe('DELETE /api/leave-requests/[id]/cancel', () => {
    test('should cancel own pending request', async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: {
          user: { id: 'user-456', email: 'owner@example.com' }
        },
        error: null
      })

      mockSupabase.from().single.mockResolvedValueOnce({
        data: {
          id: 'req-123',
          user_id: 'user-456',
          status: 'pending'
        },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/cancel', {
        method: 'DELETE'
      })

      const response = await cancelRequest(request, { params: { id: 'req-123' } })
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success', true)
      expect(data.data).toHaveProperty('status', 'cancelled')
    })

    test('should not cancel approved request', async () => {
      mockSupabase.from().single.mockResolvedValueOnce({
        data: {
          id: 'req-123',
          status: 'approved'
        },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/cancel', {
        method: 'DELETE'
      })

      const response = await cancelRequest(request, { params: { id: 'req-123' } })
      expect(response.status).toBe(400)
    })

    test('should not cancel other user request', async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: {
          user: { id: 'user-999', email: 'other@example.com' }
        },
        error: null
      })

      const request = new NextRequest('http://localhost:3000/api/leave-requests/req-123/cancel', {
        method: 'DELETE'
      })

      const response = await cancelRequest(request, { params: { id: 'req-123' } })
      expect(response.status).toBe(403)
    })
  })

  describe('POST /api/leave-requests/upload', () => {
    test('should upload file successfully', async () => {
      const formData = new FormData()
      const file = new Blob(['test content'], { type: 'application/pdf' })
      formData.append('file', file, 'test.pdf')
      formData.append('requestId', 'req-123')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData as any
      })

      const response = await uploadFile(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveProperty('success', true)
      expect(data).toHaveProperty('fileUrl')
    })

    test('should validate file type', async () => {
      const formData = new FormData()
      const file = new Blob(['test'], { type: 'text/plain' })
      formData.append('file', file, 'test.txt')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData as any
      })

      const response = await uploadFile(request)

      // Should only accept PDF, JPG, PNG
      expect(response.status).toBe(400)
    })

    test('should validate file size', async () => {
      const largeContent = new Array(10 * 1024 * 1024).join('x') // 10MB
      const formData = new FormData()
      const file = new Blob([largeContent], { type: 'application/pdf' })
      formData.append('file', file, 'large.pdf')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData as any
      })

      const response = await uploadFile(request)

      // Should reject files over 5MB
      expect(response.status).toBe(400)
    })

    test('should require authentication', async () => {
      mockSupabase.auth.getUser.mockResolvedValueOnce({
        data: { user: null },
        error: new Error('Not authenticated')
      })

      const formData = new FormData()
      formData.append('file', new Blob(['test']), 'test.pdf')

      const request = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData as any
      })

      const response = await uploadFile(request)
      expect(response.status).toBe(401)
    })
  })
})