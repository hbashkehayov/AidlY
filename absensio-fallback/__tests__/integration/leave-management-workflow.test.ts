/**
 * Integration Test Suite: Complete Leave Management Workflow
 * Coverage: End-to-end scenarios across multiple API endpoints and business logic
 */

import { NextRequest } from 'next/server'
import { POST as submitLeaveRequest } from '@/app/api/leave-requests/route'
import { POST as approveLeaveRequest } from '@/app/api/leave-requests/[id]/approve/route'
import { POST as rejectLeaveRequest } from '@/app/api/leave-requests/[id]/reject/route'
import { POST as sendNotifications } from '@/app/api/notifications/send-reminders/route'
import { POST as uploadDocuments } from '@/app/api/leave-requests/upload/route'

// Mock all dependencies
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn()
}))

jest.mock('@/lib/email/resend-client', () => ({
  resend: {
    emails: {
      send: jest.fn().mockResolvedValue({ id: 'email-123' })
    }
  },
  FROM_EMAIL: 'system@absensio.com'
}))

jest.mock('@/lib/email/email-service', () => ({
  EmailService: {
    sendLeaveApprovalNotification: jest.fn().mockResolvedValue({ messageId: 'approval-123' }),
    sendLeaveRejectionNotification: jest.fn().mockResolvedValue({ messageId: 'rejection-123' }),
    sendLeaveExpiryReminder: jest.fn().mockResolvedValue({ messageId: 'expiry-123' }),
    sendUpcomingLeaveNotification: jest.fn().mockResolvedValue({ messageId: 'upcoming-123' })
  }
}))

jest.mock('@/lib/utils/working-days', () => ({
  calculateWorkingDays: jest.fn((startDate: string, endDate: string) => {
    const start = new Date(startDate)
    const end = new Date(endDate)
    const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
    return Math.max(1, Math.floor(days * 0.7)) // Approximate working days
  })
}))

describe('Leave Management Workflow Integration Tests', () => {
  let mockSupabaseClient: any
  const mockServiceRoleKey = 'test-service-role-key'

  // Test users
  const employees = {
    john: { id: 'emp-001', email: 'john@company.com', role: 'employee', team_id: 'team-alpha' },
    jane: { id: 'emp-002', email: 'jane@company.com', role: 'employee', team_id: 'team-alpha' },
    bob: { id: 'emp-003', email: 'bob@company.com', role: 'employee', team_id: 'team-beta' }
  }

  const managers = {
    alice: { id: 'mgr-001', email: 'alice@company.com', role: 'team_lead', team_id: 'team-alpha' },
    charlie: { id: 'mgr-002', email: 'charlie@company.com', role: 'team_lead', team_id: 'team-beta' }
  }

  const admin = { id: 'adm-001', email: 'admin@company.com', role: 'admin', team_id: null }

  beforeAll(() => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = mockServiceRoleKey
  })

  beforeEach(() => {
    jest.clearAllMocks()
    setupMockSupabaseClient()
  })

  function setupMockSupabaseClient() {
    mockSupabaseClient = {
      auth: {
        getUser: jest.fn()
      },
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      neq: jest.fn().mockReturnThis(),
      single: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      lte: jest.fn().mockReturnThis(),
      storage: {
        from: jest.fn().mockReturnThis(),
        upload: jest.fn(),
        getPublicUrl: jest.fn()
      }
    }

    const { createClient } = require('@/lib/supabase/server')
    createClient.mockResolvedValue(mockSupabaseClient)
  }

  describe('Complete Employee Leave Journey', () => {
    test('should handle paid leave request submission to approval workflow', async () => {
      // Step 1: Employee submits leave request
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: employees.john },
        error: null
      })

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            id: employees.john.id,
            annual_leave_days: 25,
            used_leave_days: 10,
            role: 'employee',
            team_id: 'team-alpha'
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: {
            id: 'leave-req-001',
            user_id: employees.john.id,
            type: 'paid',
            start_date: '2024-07-01',
            end_date: '2024-07-05',
            working_days: 5,
            status: 'pending'
          },
          error: null
        })

      const submitRequest = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify({
          type: 'paid',
          start_date: '2024-07-01',
          end_date: '2024-07-05',
          reason: 'Family vacation'
        })
      })

      const submitResponse = await submitLeaveRequest(submitRequest)
      expect(submitResponse.status).toBe(201)

      // Step 2: Manager approves the request
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: managers.alice },
        error: null
      })

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            id: 'leave-req-001',
            user_id: employees.john.id,
            type: 'paid',
            status: 'pending',
            working_days: 5,
            profiles: {
              team_id: 'team-alpha',
              full_name: 'John Doe',
              email: 'john@company.com'
            }
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: managers.alice,
          error: null
        })
        .mockResolvedValueOnce({
          data: { id: 'leave-req-001', status: 'approved' },
          error: null
        })

      const approveRequest = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-001/approve', {
        method: 'POST'
      })

      const approveResponse = await approveLeaveRequest(
        approveRequest,
        { params: Promise.resolve({ id: 'leave-req-001' }) }
      )

      expect(approveResponse.status).toBe(200)
      const approveData = await approveResponse.json()
      expect(approveData.status).toBe('approved')

      // Verify email notification was sent
      const { EmailService } = require('@/lib/email/email-service')
      expect(EmailService.sendLeaveApprovalNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'leave-req-001',
          type: 'paid'
        })
      )
    })

    test('should handle leave rejection with balance restoration', async () => {
      // Employee submits request (already processed)
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: managers.alice },
        error: null
      })

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            id: 'leave-req-002',
            user_id: employees.john.id,
            type: 'paid',
            status: 'pending',
            working_days: 3,
            profiles: {
              team_id: 'team-alpha',
              full_name: 'John Doe',
              email: 'john@company.com'
            }
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: managers.alice,
          error: null
        })
        .mockResolvedValueOnce({
          data: { id: 'leave-req-002', status: 'rejected' },
          error: null
        })
        .mockResolvedValueOnce({
          data: { used_leave_days: 12 }, // 15 - 3 restored
          error: null
        })

      const rejectRequest = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-002/reject', {
        method: 'POST',
        body: JSON.stringify({
          rejection_reason: 'Insufficient team coverage during peak period'
        })
      })

      const rejectResponse = await rejectLeaveRequest(
        rejectRequest,
        { params: Promise.resolve({ id: 'leave-req-002' }) }
      )

      expect(rejectResponse.status).toBe(200)
      const rejectData = await rejectResponse.json()
      expect(rejectData.status).toBe('rejected')

      // Verify balance restoration occurred
      expect(mockSupabaseClient.update).toHaveBeenCalledWith({
        used_leave_days: 12 // Original used days (15) minus working days (3)
      })

      // Verify rejection notification
      const { EmailService } = require('@/lib/email/email-service')
      expect(EmailService.sendLeaveRejectionNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'leave-req-002',
          rejection_reason: 'Insufficient team coverage during peak period'
        })
      )
    })

    test('should handle sick leave with document upload', async () => {
      // Step 1: Upload medical certificate
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: employees.jane },
        error: null
      })

      mockSupabaseClient.storage.upload.mockResolvedValue({
        data: { path: 'emp-002/sick/medical-cert.pdf' },
        error: null
      })

      mockSupabaseClient.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.example.com/medical-cert.pdf' }
      })

      mockSupabaseClient.single.mockResolvedValue({
        data: {
          id: 'doc-001',
          file_name: 'medical-cert.pdf',
          file_url: 'https://storage.example.com/medical-cert.pdf'
        },
        error: null
      })

      const file = new File(['medical certificate content'], 'medical-cert.pdf', {
        type: 'application/pdf'
      })

      const formData = new FormData()
      formData.append('files', file)
      formData.append('leaveType', 'sick')

      const uploadRequest = new NextRequest('http://localhost:3000/api/leave-requests/upload', {
        method: 'POST',
        body: formData
      })

      const uploadResponse = await uploadDocuments(uploadRequest)
      expect(uploadResponse.status).toBe(200)

      // Step 2: Submit sick leave request (auto-approved)
      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            id: employees.jane.id,
            annual_leave_days: 25,
            used_leave_days: 5,
            role: 'employee'
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: {
            id: 'leave-req-003',
            user_id: employees.jane.id,
            type: 'sick',
            status: 'approved', // Sick leaves are auto-approved
            working_days: 2
          },
          error: null
        })

      const sickLeaveRequest = new NextRequest('http://localhost:3000/api/leave-requests', {
        method: 'POST',
        body: JSON.stringify({
          type: 'sick',
          start_date: '2024-06-15',
          end_date: '2024-06-16',
          reason: 'Medical treatment',
          attachment_ids: ['doc-001']
        })
      })

      const sickLeaveResponse = await submitLeaveRequest(sickLeaveRequest)
      expect(sickLeaveResponse.status).toBe(201)

      const sickLeaveData = await sickLeaveResponse.json()
      expect(sickLeaveData.status).toBe('approved')
    })
  })

  describe('Multi-User Scenarios', () => {
    test('should handle team capacity management', async () => {
      // Multiple team members request overlapping leave
      const teamAlphaRequests = [
        {
          id: 'leave-req-004',
          user_id: employees.john.id,
          start_date: '2024-08-01',
          end_date: '2024-08-10',
          working_days: 7
        },
        {
          id: 'leave-req-005',
          user_id: employees.jane.id,
          start_date: '2024-08-05',
          end_date: '2024-08-15',
          working_days: 8
        }
      ]

      // First request gets approved
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: managers.alice },
        error: null
      })

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            ...teamAlphaRequests[0],
            status: 'pending',
            profiles: {
              team_id: 'team-alpha',
              full_name: 'John Doe',
              email: 'john@company.com'
            }
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: managers.alice,
          error: null
        })
        .mockResolvedValueOnce({
          data: { id: 'leave-req-004', status: 'approved' },
          error: null
        })

      const approveFirstRequest = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-004/approve', {
        method: 'POST'
      })

      const firstApproval = await approveLeaveRequest(
        approveFirstRequest,
        { params: Promise.resolve({ id: 'leave-req-004' }) }
      )

      expect(firstApproval.status).toBe(200)

      // Second overlapping request gets rejected due to capacity
      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            ...teamAlphaRequests[1],
            status: 'pending',
            profiles: {
              team_id: 'team-alpha',
              full_name: 'Jane Smith',
              email: 'jane@company.com'
            }
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: managers.alice,
          error: null
        })
        .mockResolvedValueOnce({
          data: { id: 'leave-req-005', status: 'rejected' },
          error: null
        })

      const rejectSecondRequest = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-005/reject', {
        method: 'POST',
        body: JSON.stringify({
          rejection_reason: 'Team capacity: John already on leave during overlapping period'
        })
      })

      const secondRejection = await rejectLeaveRequest(
        rejectSecondRequest,
        { params: Promise.resolve({ id: 'leave-req-005' }) }
      )

      expect(secondRejection.status).toBe(200)
    })

    test('should handle cross-team permissions correctly', async () => {
      // Manager from team-beta tries to approve team-alpha request
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: managers.charlie }, // Team Beta manager
        error: null
      })

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            id: 'leave-req-006',
            user_id: employees.john.id, // Team Alpha employee
            status: 'pending',
            profiles: {
              team_id: 'team-alpha',
              full_name: 'John Doe',
              email: 'john@company.com'
            }
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: managers.charlie, // Team Beta manager
          error: null
        })

      const unauthorizedApproval = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-006/approve', {
        method: 'POST'
      })

      const response = await approveLeaveRequest(
        unauthorizedApproval,
        { params: Promise.resolve({ id: 'leave-req-006' }) }
      )

      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data.error).toContain('team members')
    })

    test('should allow admin override permissions', async () => {
      // Admin approves any team request
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: admin },
        error: null
      })

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            id: 'leave-req-007',
            user_id: employees.bob.id, // Any team
            status: 'pending',
            working_days: 3,
            profiles: {
              team_id: 'team-beta',
              full_name: 'Bob Johnson',
              email: 'bob@company.com'
            }
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: admin,
          error: null
        })
        .mockResolvedValueOnce({
          data: { id: 'leave-req-007', status: 'approved' },
          error: null
        })

      const adminApproval = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-007/approve', {
        method: 'POST'
      })

      const response = await approveLeaveRequest(
        adminApproval,
        { params: Promise.resolve({ id: 'leave-req-007' }) }
      )

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.status).toBe('approved')
    })
  })

  describe('Notification System Integration', () => {
    test('should send automated reminders for pending requests', async () => {
      const threeDaysAgo = new Date()
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3)

      mockSupabaseClient.eq
        .mockResolvedValueOnce({
          data: [], // No expiring leaves
          error: null
        })
        .mockResolvedValueOnce({
          data: [], // No upcoming leaves
          error: null
        })

      const reminderRequest = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const reminderResponse = await sendNotifications(reminderRequest)
      expect(reminderResponse.status).toBe(200)

      const data = await reminderResponse.json()
      expect(data.success).toBe(true)
      expect(data.results).toHaveProperty('expiryReminders')
      expect(data.results).toHaveProperty('upcomingLeaveNotifications')
    })

    test('should handle bulk notification scenarios', async () => {
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)

      const mockExpiredLeaves = Array.from({ length: 5 }, (_, i) => ({
        id: `leave-req-${i}`,
        type: 'paid',
        end_date: tomorrow.toISOString().split('T')[0],
        profiles: {
          full_name: `User ${i}`,
          email: `user${i}@company.com`
        }
      }))

      mockSupabaseClient.eq
        .mockResolvedValueOnce({
          data: mockExpiredLeaves,
          error: null
        })
        .mockResolvedValueOnce({
          data: [],
          error: null
        })

      const bulkReminderRequest = new NextRequest('http://localhost:3000/api/notifications/send-reminders', {
        method: 'POST',
        headers: {
          'authorization': `Bearer ${mockServiceRoleKey}`
        }
      })

      const bulkResponse = await sendNotifications(bulkReminderRequest)
      expect(bulkResponse.status).toBe(200)

      const data = await bulkResponse.json()
      expect(data.results.expiryReminders).toBe(5)

      const { EmailService } = require('@/lib/email/email-service')
      expect(EmailService.sendLeaveExpiryReminder).toHaveBeenCalledTimes(5)
    })
  })

  describe('Error Recovery and Edge Cases', () => {
    test('should handle partial system failures gracefully', async () => {
      // Scenario: Leave approval succeeds but email notification fails
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: managers.alice },
        error: null
      })

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: {
            id: 'leave-req-008',
            status: 'pending',
            working_days: 2,
            profiles: {
              team_id: 'team-alpha',
              full_name: 'John Doe',
              email: 'john@company.com'
            }
          },
          error: null
        })
        .mockResolvedValueOnce({
          data: managers.alice,
          error: null
        })
        .mockResolvedValueOnce({
          data: { id: 'leave-req-008', status: 'approved' },
          error: null
        })

      // Mock email service to fail
      const { EmailService } = require('@/lib/email/email-service')
      EmailService.sendLeaveApprovalNotification.mockRejectedValueOnce(
        new Error('Email service temporarily unavailable')
      )

      const approvalRequest = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-008/approve', {
        method: 'POST'
      })

      const response = await approveLeaveRequest(
        approvalRequest,
        { params: Promise.resolve({ id: 'leave-req-008' }) }
      )

      // Should still succeed despite email failure
      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.status).toBe('approved')
    })

    test('should maintain data consistency during concurrent requests', async () => {
      // Scenario: Multiple managers try to approve the same request
      const leaveRequest = {
        id: 'leave-req-009',
        status: 'pending',
        profiles: {
          team_id: 'team-alpha',
          full_name: 'John Doe',
          email: 'john@company.com'
        }
      }

      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: managers.alice },
        error: null
      })

      // First request succeeds
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: leaveRequest, error: null })
        .mockResolvedValueOnce({ data: managers.alice, error: null })
        .mockResolvedValueOnce({ data: { id: 'leave-req-009', status: 'approved' }, error: null })

      const firstApproval = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-009/approve', {
        method: 'POST'
      })

      const firstResponse = await approveLeaveRequest(
        firstApproval,
        { params: Promise.resolve({ id: 'leave-req-009' }) }
      )

      expect(firstResponse.status).toBe(200)

      // Second concurrent request should fail
      mockSupabaseClient.single
        .mockResolvedValueOnce({ data: { ...leaveRequest, status: 'approved' }, error: null })

      const secondApproval = new NextRequest('http://localhost:3000/api/leave-requests/leave-req-009/approve', {
        method: 'POST'
      })

      const secondResponse = await approveLeaveRequest(
        secondApproval,
        { params: Promise.resolve({ id: 'leave-req-009' }) }
      )

      expect(secondResponse.status).toBe(400)
      const data = await secondResponse.json()
      expect(data.error).toContain('pending')
    })
  })

  describe('Performance and Scale', () => {
    test('should handle high-volume leave processing efficiently', async () => {
      // Simulate processing 50 leave requests
      const batchSize = 50
      const promises = []

      for (let i = 0; i < batchSize; i++) {
        mockSupabaseClient.auth.getUser.mockResolvedValue({
          data: { user: employees.john },
          error: null
        })

        mockSupabaseClient.single.mockResolvedValue({
          data: {
            id: employees.john.id,
            annual_leave_days: 25,
            used_leave_days: 0,
            role: 'employee'
          },
          error: null
        })

        const request = new NextRequest('http://localhost:3000/api/leave-requests', {
          method: 'POST',
          body: JSON.stringify({
            type: 'paid',
            start_date: `2024-${String(7 + i % 3).padStart(2, '0')}-01`,
            end_date: `2024-${String(7 + i % 3).padStart(2, '0')}-02`,
            reason: `Batch request ${i}`
          })
        })

        promises.push(submitLeaveRequest(request))
      }

      const startTime = Date.now()
      await Promise.all(promises)
      const duration = Date.now() - startTime

      // Should process all requests within reasonable time
      expect(duration).toBeLessThan(10000) // 10 seconds
    })
  })
})