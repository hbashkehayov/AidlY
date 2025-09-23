import { EmailService } from '@/lib/email/email-service'
import { ResendEmailService } from '@/lib/email/resend-client'

// Mock ResendEmailService
jest.mock('@/lib/email/resend-client', () => ({
  ResendEmailService: {
    sendEmail: jest.fn()
  }
}))

// Mock Supabase
const mockSupabase = {
  from: jest.fn(() => ({
    insert: jest.fn(() => ({
      select: jest.fn(() => ({
        single: jest.fn(() => Promise.resolve({
          data: { id: 'test-log-id' },
          error: null
        }))
      }))
    })),
    update: jest.fn(() => ({
      eq: jest.fn(() => Promise.resolve({
        data: {},
        error: null
      }))
    }))
  }))
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(mockSupabase))
}))

// Mock console methods
console.log = jest.fn()
console.error = jest.fn()

describe('EmailService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('sendLeaveApprovalNotification', () => {
    const mockRequestData = {
      id: 'test-request-id',
      type: 'Annual Leave',
      start_date: '2024-01-15',
      end_date: '2024-01-19',
      working_days: 5,
      status: 'approved',
      reason: 'Family vacation',
      user: {
        full_name: 'John Doe',
        email: 'john.doe@example.com'
      },
      approver: {
        full_name: 'Jane Manager',
        email: 'jane.manager@example.com'
      }
    }

    test('should send approval notification successfully', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      const result = await EmailService.sendLeaveApprovalNotification(mockRequestData)

      expect(ResendEmailService.sendEmail).toHaveBeenCalledWith(
        'john.doe@example.com',
        '✅ Leave Request Approved - Annual Leave leave',
        expect.stringContaining('Leave Request Approved'),
      )

      expect(mockSupabase.from).toHaveBeenCalledWith('email_logs')
      expect(result.success).toBe(true)
    })

    test('should handle email content correctly', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      await EmailService.sendLeaveApprovalNotification(mockRequestData)

      const emailCall = (ResendEmailService.sendEmail as jest.Mock).mock.calls[0]
      const htmlContent = emailCall[2]

      expect(htmlContent).toContain('Leave Request Approved')
      expect(htmlContent).toContain('John Doe')
      expect(htmlContent).toContain('Annual Leave')
      expect(htmlContent).toContain('5 working days')
      expect(htmlContent).toContain('Family vacation')
      expect(htmlContent).toContain('Jane Manager')
    })

    test('should handle missing approver gracefully', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      const requestDataWithoutApprover = {
        ...mockRequestData,
        approver: undefined
      }

      const result = await EmailService.sendLeaveApprovalNotification(requestDataWithoutApprover)

      expect(result.success).toBe(true)
      expect(ResendEmailService.sendEmail).toHaveBeenCalled()
    })

    test('should handle email sending failure', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: false,
        error: { message: 'Email sending failed' }
      })

      const result = await EmailService.sendLeaveApprovalNotification(mockRequestData)

      expect(result.success).toBe(false)
      expect(result.error).toEqual({ message: 'Email sending failed' })
      expect(mockSupabase.from().update).toHaveBeenCalledWith({
        status: 'failed',
        error_message: 'Email sending failed'
      })
    })

    test('should handle database logging errors gracefully', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      mockSupabase.from.mockReturnValueOnce({
        insert: jest.fn(() => ({
          select: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: null,
              error: { message: 'Database error' }
            }))
          }))
        }))
      })

      const result = await EmailService.sendLeaveApprovalNotification(mockRequestData)

      expect(result.success).toBe(true) // Should still succeed despite logging error
      expect(console.error).toHaveBeenCalledWith('Failed to create email log:', { message: 'Database error' })
    })
  })

  describe('sendLeaveRejectionNotification', () => {
    const mockRequestData = {
      id: 'test-request-id',
      type: 'Annual Leave',
      start_date: '2024-01-15',
      end_date: '2024-01-19',
      working_days: 5,
      status: 'rejected',
      reason: 'Family vacation',
      user: {
        full_name: 'John Doe',
        email: 'john.doe@example.com'
      },
      approver: {
        full_name: 'Jane Manager',
        email: 'jane.manager@example.com'
      }
    }

    test('should send rejection notification successfully', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      const result = await EmailService.sendLeaveRejectionNotification(
        mockRequestData,
        'Insufficient staff coverage'
      )

      expect(ResendEmailService.sendEmail).toHaveBeenCalledWith(
        'john.doe@example.com',
        '❌ Leave Request Rejected - Annual Leave leave',
        expect.stringContaining('Leave Request Rejected'),
      )

      expect(result.success).toBe(true)
    })

    test('should include rejection reason in email content', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      const rejectionReason = 'Insufficient staff coverage during requested period'
      await EmailService.sendLeaveRejectionNotification(mockRequestData, rejectionReason)

      const emailCall = (ResendEmailService.sendEmail as jest.Mock).mock.calls[0]
      const htmlContent = emailCall[2]

      expect(htmlContent).toContain('Leave Request Rejected')
      expect(htmlContent).toContain(rejectionReason)
      expect(htmlContent).toContain('John Doe')
      expect(htmlContent).toContain('Jane Manager')
    })

    test('should handle missing rejection reason', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      const result = await EmailService.sendLeaveRejectionNotification(mockRequestData)

      expect(result.success).toBe(true)
      expect(ResendEmailService.sendEmail).toHaveBeenCalled()
    })
  })

  describe('sendLeaveExpiryReminder', () => {
    const mockRequestData = {
      id: 'test-request-id',
      type: 'Annual Leave',
      start_date: '2024-01-15',
      end_date: '2024-01-19',
      working_days: 5,
      status: 'approved',
      user: {
        full_name: 'John Doe',
        email: 'john.doe@example.com'
      }
    }

    test('should send expiry reminder successfully', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      const result = await EmailService.sendLeaveExpiryReminder(mockRequestData)

      expect(ResendEmailService.sendEmail).toHaveBeenCalledWith(
        'john.doe@example.com',
        '⏰ Leave Reminder - Your leave ends tomorrow',
        expect.stringContaining('Leave Ending Tomorrow'),
      )

      expect(result.success).toBe(true)
    })

    test('should include correct dates in reminder', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      await EmailService.sendLeaveExpiryReminder(mockRequestData)

      const emailCall = (ResendEmailService.sendEmail as jest.Mock).mock.calls[0]
      const htmlContent = emailCall[2]

      expect(htmlContent).toContain('Leave Ending Tomorrow')
      expect(htmlContent).toContain('John Doe')
      expect(htmlContent).toContain('Annual Leave')
    })
  })

  describe('sendUpcomingLeaveNotification', () => {
    const mockEmployeeData = {
      full_name: 'John Doe',
      email: 'john.doe@example.com'
    }

    const mockRequestData = {
      id: 'test-request-id',
      type: 'Annual Leave',
      start_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 7 days from now
      end_date: '2024-01-19',
      working_days: 5,
      status: 'approved',
      reason: 'Family vacation',
      user: {
        full_name: 'John Doe',
        email: 'john.doe@example.com'
      }
    }

    test('should send upcoming leave notifications to multiple recipients', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      const recipients = ['manager@example.com', 'hr@example.com', 'team@example.com']
      const result = await EmailService.sendUpcomingLeaveNotification(
        recipients,
        mockEmployeeData,
        mockRequestData
      )

      expect(ResendEmailService.sendEmail).toHaveBeenCalledTimes(3)
      expect(result).toHaveLength(3)

      recipients.forEach((email, index) => {
        expect((ResendEmailService.sendEmail as jest.Mock).mock.calls[index][0]).toBe(email)
        expect((ResendEmailService.sendEmail as jest.Mock).mock.calls[index][1]).toContain('Upcoming Leave - John Doe in 7 days')
      })
    })

    test('should calculate days until leave correctly', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockResolvedValue({
        success: true,
        data: { id: 'resend-id-123' }
      })

      const recipients = ['manager@example.com']
      await EmailService.sendUpcomingLeaveNotification(
        recipients,
        mockEmployeeData,
        mockRequestData
      )

      const emailCall = (ResendEmailService.sendEmail as jest.Mock).mock.calls[0]
      const subject = emailCall[1]
      const htmlContent = emailCall[2]

      expect(subject).toContain('in 7 days')
      expect(htmlContent).toContain('starting in <strong>7 days</strong>')
    })

    test('should handle some email failures gracefully', async () => {
      (ResendEmailService.sendEmail as jest.Mock)
        .mockResolvedValueOnce({ success: true, data: { id: 'resend-1' } })
        .mockResolvedValueOnce({ success: false, error: { message: 'Failed' } })
        .mockResolvedValueOnce({ success: true, data: { id: 'resend-3' } })

      const recipients = ['email1@example.com', 'email2@example.com', 'email3@example.com']
      const result = await EmailService.sendUpcomingLeaveNotification(
        recipients,
        mockEmployeeData,
        mockRequestData
      )

      expect(result).toHaveLength(3)
      expect(result[0].status).toBe('fulfilled')
      expect(result[1].status).toBe('fulfilled') // Promise.allSettled doesn't reject
      expect(result[2].status).toBe('fulfilled')
    })
  })

  describe('Error Handling', () => {
    test('should handle unexpected errors in sendEmail', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockRejectedValue(new Error('Network error'))

      const mockRequestData = {
        id: 'test-request-id',
        type: 'Annual Leave',
        start_date: '2024-01-15',
        end_date: '2024-01-19',
        working_days: 5,
        status: 'approved',
        user: {
          full_name: 'John Doe',
          email: 'john.doe@example.com'
        }
      }

      const result = await EmailService.sendLeaveApprovalNotification(mockRequestData)

      expect(result.success).toBe(false)
      expect(result.error).toBeInstanceOf(Error)
      expect(console.error).toHaveBeenCalledWith('Failed to send email:', expect.any(Error))
    })

    test('should handle email log update failures', async () => {
      (ResendEmailService.sendEmail as jest.Mock).mockRejectedValue(new Error('Network error'))

      mockSupabase.from.mockReturnValueOnce({
        insert: jest.fn(() => ({
          select: jest.fn(() => ({
            single: jest.fn(() => Promise.resolve({
              data: { id: 'test-log-id' },
              error: null
            }))
          }))
        })),
        update: jest.fn(() => ({
          eq: jest.fn(() => Promise.reject(new Error('Update failed')))
        }))
      })

      const mockRequestData = {
        id: 'test-request-id',
        type: 'Annual Leave',
        start_date: '2024-01-15',
        end_date: '2024-01-19',
        working_days: 5,
        status: 'approved',
        user: {
          full_name: 'John Doe',
          email: 'john.doe@example.com'
        }
      }

      const result = await EmailService.sendLeaveApprovalNotification(mockRequestData)

      expect(result.success).toBe(false)
      expect(console.error).toHaveBeenCalledWith('Failed to update email log:', expect.any(Error))
    })
  })
})