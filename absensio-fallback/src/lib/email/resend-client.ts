import { Resend } from 'resend'

// Initialize Resend client
export const resend = new Resend(process.env.RESEND_API_KEY)

export const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'noreply@yourdomain.com'

// Email service using Resend
export class ResendEmailService {
  static async sendEmail(to: string, subject: string, html: string) {
    try {
      const { data, error } = await resend.emails.send({
        from: FROM_EMAIL,
        to: [to],
        subject,
        html,
      })

      if (error) {
        console.error('Resend error:', error)
        return { success: false, error }
      }

      console.log('✅ Email sent successfully:', { to, subject, id: data?.id })
      return { success: true, data }
    } catch (error) {
      console.error('Failed to send email via Resend:', error)
      return { success: false, error }
    }
  }

  static async sendBulkEmails(emails: Array<{ to: string; subject: string; html: string }>) {
    try {
      const promises = emails.map(({ to, subject, html }) =>
        this.sendEmail(to, subject, html)
      )

      const results = await Promise.allSettled(promises)
      return results
    } catch (error) {
      console.error('Failed to send bulk emails:', error)
      return []
    }
  }
}