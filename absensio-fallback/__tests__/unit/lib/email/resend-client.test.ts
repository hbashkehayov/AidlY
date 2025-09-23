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
console.log = jest.fn()
console.error = jest.fn()

describe('ResendEmailService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.RESEND_API_KEY = 'test-api-key'
    process.env.RESEND_FROM_EMAIL = 'noreply@absensio.com'
  })

  afterEach(() => {
    delete process.env.RESEND_API_KEY
    delete process.env.RESEND_FROM_EMAIL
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
        from: 'noreply@absensio.com',
        to: 'recipient@example.com',
        subject: 'Test Subject',
        html: '<h1>Test HTML Content</h1>'
      })

      expect(result.success).toBe(true)
      expect(result.data).toEqual({ id: 'email-id-123' })
      expect(console.log).toHaveBeenCalledWith('✅ Email sent successfully via Resend:', { id: 'email-id-123' })
    })

    test('should handle Resend API errors', async () => {
      const mockError = new Error('Invalid API key')
      mockResend.emails.send.mockRejectedValue(mockError)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.error).toBe(mockError)
      expect(console.error).toHaveBeenCalledWith('❌ Failed to send email via Resend:', mockError)
    })

    test('should handle response with error field', async () => {
      const mockResponse = {
        data: null,
        error: { message: 'Email validation failed' }
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail(
        'invalid-email',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.error).toEqual({ message: 'Email validation failed' })
      expect(console.error).toHaveBeenCalledWith('❌ Failed to send email via Resend:', { message: 'Email validation failed' })
    })

    test('should use default from email when RESEND_FROM_EMAIL is not set', async () => {
      delete process.env.RESEND_FROM_EMAIL

      const mockResponse = {
        data: { id: 'email-id-123' },
        error: null
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(mockResend.emails.send).toHaveBeenCalledWith({
        from: 'noreply@absensio.com',
        to: 'recipient@example.com',
        subject: 'Test Subject',
        html: '<h1>Test HTML Content</h1>'
      })
    })

    test('should handle missing API key gracefully', async () => {
      delete process.env.RESEND_API_KEY

      const mockError = new Error('API key is required')
      mockResend.emails.send.mockRejectedValue(mockError)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.error).toBe(mockError)
    })

    test('should handle network timeouts', async () => {
      const timeoutError = new Error('Request timeout')
      timeoutError.name = 'TimeoutError'
      mockResend.emails.send.mockRejectedValue(timeoutError)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.error).toBe(timeoutError)
      expect(console.error).toHaveBeenCalledWith('❌ Failed to send email via Resend:', timeoutError)
    })

    test('should handle rate limiting errors', async () => {
      const rateLimitError = new Error('Rate limit exceeded')
      rateLimitError.name = 'RateLimitError'
      mockResend.emails.send.mockRejectedValue(rateLimitError)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.error).toBe(rateLimitError)
    })

    test('should handle very long email content', async () => {
      const longHtmlContent = '<h1>Test</h1>' + 'x'.repeat(10000)

      const mockResponse = {
        data: { id: 'email-id-123' },
        error: null
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        longHtmlContent
      )

      expect(result.success).toBe(true)
      expect(mockResend.emails.send).toHaveBeenCalledWith({
        from: 'noreply@absensio.com',
        to: 'recipient@example.com',
        subject: 'Test Subject',
        html: longHtmlContent
      })
    })

    test('should handle special characters in subject and content', async () => {
      const specialSubject = 'Test Subject with émojis 🎉 and spëcial chars'
      const specialContent = '<h1>Content with émojis 🚀 and spëcial characters</h1>'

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
        from: 'noreply@absensio.com',
        to: 'recipient@example.com',
        subject: specialSubject,
        html: specialContent
      })
    })

    test('should handle multiple email addresses', async () => {
      const mockResponse = {
        data: { id: 'email-id-123' },
        error: null
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail(
        'recipient1@example.com,recipient2@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(true)
      expect(mockResend.emails.send).toHaveBeenCalledWith({
        from: 'noreply@absensio.com',
        to: 'recipient1@example.com,recipient2@example.com',
        subject: 'Test Subject',
        html: '<h1>Test HTML Content</h1>'
      })
    })
  })

  describe('Edge Cases', () => {
    test('should handle undefined response data', async () => {
      mockResend.emails.send.mockResolvedValue(undefined)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.data).toBeUndefined()
    })

    test('should handle null response', async () => {
      mockResend.emails.send.mockResolvedValue(null)

      const result = await ResendEmailService.sendEmail(
        'recipient@example.com',
        'Test Subject',
        '<h1>Test HTML Content</h1>'
      )

      expect(result.success).toBe(false)
      expect(result.data).toBeNull()
    })

    test('should handle empty string inputs', async () => {
      const mockResponse = {
        data: { id: 'email-id-123' },
        error: null
      }
      mockResend.emails.send.mockResolvedValue(mockResponse)

      const result = await ResendEmailService.sendEmail('', '', '')

      expect(result.success).toBe(true)
      expect(mockResend.emails.send).toHaveBeenCalledWith({
        from: 'noreply@absensio.com',
        to: '',
        subject: '',
        html: ''
      })
    })
  })
})