import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

export interface EmailTemplate {
  to: string | string[]
  subject: string
  html: string
  text?: string
  from?: string
  replyTo?: string
}

export async function sendEmail(template: EmailTemplate) {
  try {
    const { data, error } = await resend.emails.send({
      from: template.from || process.env.RESEND_FROM_EMAIL || 'Absensio <noreply@absensio.com>',
      to: template.to,
      subject: template.subject,
      html: template.html,
      text: template.text,
      reply_to: template.replyTo
    })

    if (error) {
      console.error('Error sending email:', error)
      return { success: false, error }
    }

    return { success: true, data }
  } catch (error) {
    console.error('Error sending email:', error)
    return { success: false, error }
  }
}

// Email templates
export const emailTemplates = {
  welcome: (name: string, email: string) => ({
    subject: 'Welcome to Absensio',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #333;">Welcome to Absensio, ${name}!</h1>
        <p>Your account has been successfully created with the email: ${email}</p>
        <p>You can now log in to access the attendance management system.</p>
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/login" 
           style="display: inline-block; padding: 10px 20px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          Log In to Absensio
        </a>
      </div>
    `,
    text: `Welcome to Absensio, ${name}! Your account has been created with ${email}. You can now log in at ${process.env.NEXT_PUBLIC_APP_URL}/login`
  }),

  passwordReset: (resetLink: string) => ({
    subject: 'Reset Your Absensio Password',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #333;">Password Reset Request</h1>
        <p>You requested to reset your password. Click the link below to proceed:</p>
        <a href="${resetLink}" 
           style="display: inline-block; padding: 10px 20px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          Reset Password
        </a>
        <p style="margin-top: 20px; color: #666;">
          This link will expire in 1 hour. If you didn't request this, please ignore this email.
        </p>
      </div>
    `,
    text: `You requested to reset your password. Visit this link to proceed: ${resetLink}. This link will expire in 1 hour.`
  }),

  attendanceReminder: (name: string) => ({
    subject: 'Attendance Reminder - Absensio',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #333;">Attendance Reminder</h1>
        <p>Hi ${name},</p>
        <p>This is a friendly reminder to mark your attendance for today.</p>
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard" 
           style="display: inline-block; padding: 10px 20px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          Mark Attendance
        </a>
      </div>
    `,
    text: `Hi ${name}, this is a reminder to mark your attendance for today. Visit ${process.env.NEXT_PUBLIC_APP_URL}/dashboard`
  }),

  monthlyReport: (name: string, reportUrl: string) => ({
    subject: 'Your Monthly Attendance Report - Absensio',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #333;">Monthly Attendance Report</h1>
        <p>Hi ${name},</p>
        <p>Your monthly attendance report is ready for download.</p>
        <a href="${reportUrl}" 
           style="display: inline-block; padding: 10px 20px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          Download Report
        </a>
      </div>
    `,
    text: `Hi ${name}, your monthly attendance report is ready. Download it at: ${reportUrl}`
  })
}