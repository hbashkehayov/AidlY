/**
 * Test Suite: /api/leave-requests/[id]/reject
 * Coverage: Leave request rejection workflow with permissions and notifications
 */

import { NextRequest } from 'next/server'
import { POST } from '@/app/api/leave-requests/[id]/reject/route'

// Mock dependencies
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn()
}))

jest.mock('@/lib/email/email-service', () => ({
  EmailService: {
    sendLeaveRejectionNotification: jest.fn().mockResolvedValue({ messageId: 'reject-123' })
  }
}))

jest.mock('@/lib/utils/working-days', () => ({
  calculateWorkingDays: jest.fn((startDate, endDate) => {
    const start = new Date(startDate)
    const end = new Date(endDate)
    const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
    return Math.max(1, Math.floor(days * 0.7)) // Approximate working days
  })
}))

describe('/api/leave-requests/[id]/reject', () => {
  let mockSupabaseClient: any
  const mockRequestId = 'leave-req-123'

  const mockUser = {
    id: 'user-123',
    email: 'manager@example.com'
  }

  const mockLeaveRequest = {
    id: mockRequestId,
    user_id: 'employee-456',
    type: 'paid',
    status: 'pending',
    start_date: '2024-07-01',
    end_date: '2024-07-05',
    working_days: 5,
    reason: 'Family vacation',
    profiles: {
      team_id: 'team-123',
      full_name: 'John Employee',
      email: 'john@example.com'
    }
  }

  const mockUserProfile = {
    id: mockUser.id,
    role: 'team_lead',
    team_id: 'team-123'
  }

  beforeEach(() => {
    jest.clearAllMocks()

    // Setup mock Supabase client
    mockSupabaseClient = {
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: mockUser },
          error: null
        })
      },
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis()
    }

    const { createClient } = require('@/lib/supabase/server')
    createClient.mockResolvedValue(mockSupabaseClient)
  })

  describe('Authentication', () => {
    test('should reject unauthenticated requests', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Not authenticated' }
      })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Not available' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toBe('Unauthorized')
    })
  })

  describe('Input Validation', () => {
    test('should require rejection reason', async () => {
      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({})
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Rejection reason is required')
    })

    test('should reject empty rejection reason', async () => {
      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: '   ' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Rejection reason is required')
    })
  })

  describe('Leave Request Validation', () => {
    test('should return 404 for non-existent leave request', async () => {
      mockSupabaseClient.single.mockResolvedValue({
        data: null,
        error: { message: 'Not found' }
      })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/invalid-id/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Not available' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: 'invalid-id' }) })

      expect(response.status).toBe(404)
      const data = await response.json()
      expect(data.error).toBe('Leave request not found')
    })

    test('should not allow rejecting non-pending requests', async () => {
      mockSupabaseClient.single.mockResolvedValue({
        data: { ...mockLeaveRequest, status: 'approved' },
        error: null
      })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Changed my mind' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Only pending requests can be rejected')
    })

    test('should not allow rejecting sick leaves', async () => {
      mockSupabaseClient.single.mockResolvedValue({
        data: { ...mockLeaveRequest, type: 'sick' },
        error: null
      })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Invalid' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Sick leaves are automatically approved and cannot be rejected')
    })
  })

  describe('Permission Checks', () => {
    beforeEach(() => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: mockLeaveRequest, error: null }) // Leave request
    })

    test('should allow team lead to reject team member requests', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: mockUserProfile, error: null }) // User profile
        .mockResolvedValueOnce({ data: { id: mockRequestId }, error: null }) // Update result

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Insufficient coverage' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.id).toBe(mockRequestId)
      expect(data.status).toBe('rejected')
    })

    test('should allow admin to reject any request', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { ...mockUserProfile, role: 'admin', team_id: 'other-team' }, error: null })
        .mockResolvedValueOnce({ data: { id: mockRequestId }, error: null })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Budget constraints' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(200)
    })

    test('should deny non-team-lead from rejecting requests', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { ...mockUserProfile, role: 'employee' }, error: null })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Not authorized' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data.error).toBe('Forbidden: Insufficient permissions')
    })

    test('should deny team lead from rejecting other team requests', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { ...mockUserProfile, team_id: 'other-team' }, error: null })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Not my team' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data.error).toBe('Forbidden: You can only reject requests from your team members')
    })

    test('should allow accountant to reject requests', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { ...mockUserProfile, role: 'accountant' }, error: null })
        .mockResolvedValueOnce({ data: { id: mockRequestId }, error: null })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Documentation incomplete' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(200)
    })
  })

  describe('Leave Balance Restoration', () => {
    beforeEach(() => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: mockLeaveRequest, error: null })
        .mockResolvedValueOnce({ data: mockUserProfile, error: null })
    })

    test('should restore leave balance for paid leave', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { id: mockRequestId }, error: null }) // Update result
        .mockResolvedValueOnce({ data: { used_leave_days: 10 }, error: null }) // Profile update

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Peak season conflict' })
      })

      await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      // Verify leave request update
      expect(mockSupabaseClient.update).toHaveBeenCalledWith({
        status: 'rejected',
        rejection_reason: 'Peak season conflict',
        approver_id: mockUser.id,
        approved_at: expect.any(String)
      })

      // Verify balance restoration
      expect(mockSupabaseClient.update).toHaveBeenCalledWith({
        used_leave_days: 5 // 10 - 5 working days
      })
    })

    test('should not restore balance for unpaid leave', async () => {
      const unpaidRequest = { ...mockLeaveRequest, type: 'unpaid' }
      mockSupabaseClient.single
        .mockReset()
        .mockResolvedValueOnce({ data: unpaidRequest, error: null })
        .mockResolvedValueOnce({ data: mockUserProfile, error: null })
        .mockResolvedValueOnce({ data: { id: mockRequestId }, error: null })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Not approved' })
      })

      await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      // Should only update leave request, not profile balance
      expect(mockSupabaseClient.from).toHaveBeenCalledTimes(3) // leave_requests (get), profiles (get), leave_requests (update)
    })
  })

  describe('Email Notifications', () => {
    beforeEach(() => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: mockLeaveRequest, error: null })
        .mockResolvedValueOnce({ data: mockUserProfile, error: null })
        .mockResolvedValueOnce({ data: { id: mockRequestId }, error: null })
    })

    test('should send rejection email notification', async () => {
      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Team capacity issues' })
      })

      await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      const { EmailService } = require('@/lib/email/email-service')
      expect(EmailService.sendLeaveRejectionNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          id: mockRequestId,
          type: 'paid',
          rejection_reason: 'Team capacity issues',
          user: expect.objectContaining({
            email: 'john@example.com',
            full_name: 'John Employee'
          })
        })
      )
    })

    test('should continue processing even if email fails', async () => {
      const { EmailService } = require('@/lib/email/email-service')
      EmailService.sendLeaveRejectionNotification.mockRejectedValueOnce(new Error('Email service down'))

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Department restructuring' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.status).toBe('rejected')
    })
  })

  describe('Error Handling', () => {
    test('should handle database errors gracefully', async () => {
      mockSupabaseClient.single.mockRejectedValueOnce(new Error('Database connection failed'))

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Error test' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toBe('Failed to reject leave request')
    })

    test('should handle profile update failures', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: mockLeaveRequest, error: null })
        .mockResolvedValueOnce({ data: mockUserProfile, error: null })
        .mockResolvedValueOnce({ data: { id: mockRequestId }, error: null })
        .mockResolvedValueOnce({ data: null, error: { message: 'Profile update failed' } })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Test reason' })
      })

      const response = await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      // Should still succeed as balance update is not critical
      expect(response.status).toBe(200)
    })
  })

  describe('Concurrent Request Handling', () => {
    test('should handle multiple rejection requests safely', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: mockLeaveRequest, error: null })
        .mockResolvedValueOnce({ data: mockUserProfile, error: null })

      // First rejection succeeds
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { id: mockRequestId, status: 'rejected' }, error: null })

      const request1 = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'First rejection' })
      })

      const response1 = await POST(request1, { params: Promise.resolve({ id: mockRequestId }) })
      expect(response1.status).toBe(200)

      // Reset for second request
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { ...mockLeaveRequest, status: 'rejected' }, error: null })

      const request2 = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Second rejection' })
      })

      const response2 = await POST(request2, { params: Promise.resolve({ id: mockRequestId }) })
      expect(response2.status).toBe(400)
      const data = await response2.json()
      expect(data.error).toBe('Only pending requests can be rejected')
    })
  })

  describe('Audit Trail', () => {
    test('should include approver and timestamp in rejection', async () => {
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: mockLeaveRequest, error: null })
        .mockResolvedValueOnce({ data: mockUserProfile, error: null })
        .mockResolvedValueOnce({ data: { id: mockRequestId }, error: null })

      const request = new NextRequest(`http://localhost:3000/api/leave-requests/${mockRequestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: 'Policy violation' })
      })

      await POST(request, { params: Promise.resolve({ id: mockRequestId }) })

      expect(mockSupabaseClient.update).toHaveBeenCalledWith(
        expect.objectContaining({
          approver_id: mockUser.id,
          approved_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
        })
      )
    })
  })
})