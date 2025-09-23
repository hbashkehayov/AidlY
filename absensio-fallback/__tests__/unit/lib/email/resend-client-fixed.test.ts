import { ResendEmailService, resend, FROM_EMAIL } from '@/lib/email/resend-client'

// Mock the Resend client
const mockResend = {
  emails: {
    send: jest.fn()
  }
}

jest.mock('resend', () => ({
  Resend: jest.fn(() => mockResend)
}))

// Mock console methods
const consoleSpy = {
  log: jest.spyOn(console, 'log').mockImplementation(),
  error: jest.spyOn(console, 'error').mockImplementation()
}

describe('ResendEmailService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.RESEND_API_KEY = 'test-api-key'
    process.env.RESEND_FROM_EMAIL = 'noreply@absensio.com'
  })

  afterEach(() => {
    delete process.env.RESEND_API_KEY
    delete process.env.RESEND_FROM_EMAIL
    consoleSpy.log.mockClear()
    consoleSpy.error.mockClear()
  })

  describe('resend client initialization', () => {
    test('should initialize resend client with API key', () => {
      expect(resend).toBeDefined()
    })

    test('should set FROM_EMAIL correctly', () => {
      expect(FROM_EMAIL).toBe('noreply@absensio.com')
    })

    test('should use default FROM_EMAIL when env var not set', () => {
      delete process.env.RESEND_FROM_EMAIL
      // Need to re-require the module to test default value
      const { FROM_EMAIL: defaultFromEmail } = require('@/lib/email/resend-client')
      expect(defaultFromEmail).toBe('noreply@yourdomain.com')
    })
  })

  describe('sendEmail', () => {
    test('should send email successfully', async () => {
      const mockResponse = {
        data: { id: 'email-id-123' },
        error: null
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(mockResend.emails.send).toHaveBeenCalledWith({
        from: FROM_EMAIL,
        to: ['recipient@example.com'],
        subject: 'Test Subject',
        html: '<h1>Test HTML Content</h1>'
      })

      expect(result.success).toBe(true)
      expect(result.data).toEqual({ id: 'email-id-123' })
      expect(consoleSpy.log).toHaveBeenCalledWith(
        '✅ Email sent successfully:',
        { to: 'recipient@example.com', subject: 'Test Subject', id: 'email-id-123' }
      )
    })

    test('should handle Resend API error response', async () => {
      const mockResponse = {
        data: null,
        error: { message: 'Invalid API key', name: 'validation_error' }
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.error).toEqual({ message: 'Invalid API key', name: 'validation_error' })
      expect(consoleSpy.error).toHaveBeenCalledWith(
        'Resend error:',
        { message: 'Invalid API key', name: 'validation_error' }
      )
    })

    test('should handle network/exception errors', async () => {
      const networkError = new Error('Network timeout')
      mockResend.emails.send.mockRejectedValue(networkError)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.error).toBe(networkError)
      expect(consoleSpy.error).toHaveBeenCalledWith(
        'Failed to send email via Resend:',
        networkError
      )
    })

    test('should handle missing data in successful response', async () => {
      const mockResponse = {
        data: null,
        error: null
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(true)
      expect(result.data).toBeNull()
      expect(consoleSpy.log).toHaveBeenCalledWith(
        '✅ Email sent successfully:',
        { to: 'recipient@example.com', subject: 'Test Subject', id: undefined }
      )
    })

    test('should handle empty recipient email', async () => {
      const mockResponse = {
        data: { id: 'email-id-123' },
        error: null
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail('', 'Test Subject', '<h1>Test HTML Content</h1>')

      expect(mockResend.emails.send).toHaveBeenCalledWith({
        from: FROM_EMAIL,
        to: [''],
        subject: 'Test Subject',
        html: '<h1>Test HTML Content</h1>'
      })
      expect(result.success).toBe(true)
    })

    test('should handle special characters in email content', async () => {
      const specialContent = '<h1>Test with émojis 🎉 and spëcial chars</h1>'
      const specialSubject = 'Subject with émojis 🚀'

      const mockResponse = {
        data: { id: 'email-id-123' },
        error: null
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        specialSubject,
        specialContent
      )

      expect(result.success).toBe(true)
      expect(mockResend.emails.send).toHaveBeenCalledWith({
        from: FROM_EMAIL,
        to: ['recipient@example.com'],
        subject: specialSubject,
        html: specialContent
      })
    })
  })

  describe('sendBulkEmails', () => {
    test('should send multiple emails successfully', async () => {
      const mockResponse1 = { data: { id: 'email-1' }, error: null }
      const mockResponse2 = { data: { id: 'email-2' }, error: null }

      mockResend.emails.send
        .mockResolvedValueOnce(mockResponse1)
        .mockResolvedValueOnce(mockResponse2)

      const emails = [
        { to: 'user1@example.com', subject: 'Subject 1', html: '<h1>Content 1</h1>' },
        { to: 'user2@example.com', subject: 'Subject 2', html: '<h1>Content 2</h1>' }
      ]

      const results = await ResendEmailService.sendBulkEmails(emails)

      expect(results).toHaveLength(2)
      expect(results[0]).toMatchObject({ status: 'fulfilled', value: { success: true, data: { id: 'email-1' } } })
      expect(results[1]).toMatchObject({ status: 'fulfilled', value: { success: true, data: { id: 'email-2' } } })
      expect(mockResend.emails.send).toHaveBeenCalledTimes(2)
    })

    test('should handle mixed success/failure in bulk emails', async () => {
      const mockSuccessResponse = { data: { id: 'email-1' }, error: null }
      const mockErrorResponse = { data: null, error: { message: 'Invalid email' } }

      mockResend.emails.send
        .mockResolvedValueOnce(mockSuccessResponse)
        .mockResolvedValueOnce(mockErrorResponse)

      const emails = [
        { to: 'valid@example.com', subject: 'Subject 1', html: '<h1>Content 1</h1>' },
        { to: 'invalid-email', subject: 'Subject 2', html: '<h1>Content 2</h1>' }
      ]

      const results = await ResendEmailService.sendBulkEmails(emails)

      expect(results).toHaveLength(2)
      expect(results[0]).toMatchObject({
        status: 'fulfilled',
        value: { success: true, data: { id: 'email-1' } }
      })
      expect(results[1]).toMatchObject({
        status: 'fulfilled',
        value: { success: false, error: { message: 'Invalid email' } }
      })
    })

    test('should handle exceptions in bulk emails', async () => {
      mockResend.emails.send
        .mockResolvedValueOnce({ data: { id: 'email-1' }, error: null })
        .mockRejectedValueOnce(new Error('Network error'))

      const emails = [
        { to: 'user1@example.com', subject: 'Subject 1', html: '<h1>Content 1</h1>' },
        { to: 'user2@example.com', subject: 'Subject 2', html: '<h1>Content 2</h1>' }
      ]

      const results = await ResendEmailService.sendBulkEmails(emails)

      expect(results).toHaveLength(2)
      expect(results[0]).toMatchObject({
        status: 'fulfilled',
        value: { success: true, data: { id: 'email-1' } }
      })
      expect(results[1]).toMatchObject({
        status: 'fulfilled',
        value: { success: false, error: expect.any(Error) }
      })
    })

    test('should handle empty emails array', async () => {
      const results = await ResendEmailService.sendBulkEmails([])

      expect(results).toHaveLength(0)
      expect(mockResend.emails.send).not.toHaveBeenCalled()
    })

    test('should handle bulk email operation failure', async () => {
      // Mock a scenario where Promise.allSettled itself fails (very edge case)
      const originalAllSettled = Promise.allSettled
      Promise.allSettled = jest.fn().mockRejectedValue(new Error('Promise.allSettled failed'))

      const emails = [
        { to: 'user1@example.com', subject: 'Subject 1', html: '<h1>Content 1</h1>' }
      ]

      const results = await ResendEmailService.sendBulkEmails(emails)

      expect(results).toEqual([])
      expect(consoleSpy.error).toHaveBeenCalledWith(
        'Failed to send bulk emails:',
        expect.any(Error)
      )

      // Restore original
      Promise.allSettled = originalAllSettled
    })

    test('should handle large bulk email batches', async () => {
      const mockResponse = { data: { id: 'email-batch' }, error: null }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const emails = Array.from({ length: 10 }, (_, i) => ({
        to: `user${i}@example.com`,
        subject: `Subject ${i}`,
        html: `<h1>Content ${i}</h1>`
      }))

      const results = await ResendEmailService.sendBulkEmails(emails)

      expect(results).toHaveLength(10)
      expect(mockResend.emails.send).toHaveBeenCalledTimes(10)
      results.forEach(result => {
        expect(result).toMatchObject({
          status: 'fulfilled',
          value: { success: true, data: { id: 'email-batch' } }
        })
      })
    })
  })
})