import { createClient } from '@/lib/supabase/server'
import { ResendEmailService } from './resend-client'

interface LeaveRequestData {
  id: string
  type: string
  start_date: string
  end_date: string
  working_days: number
  status: string
  reason?: string
  user: {
    full_name: string
    email: string
  }
  approver?: {
    full_name: string
    email: string
  }
}

export class EmailService {
  private static async sendEmail(
    to: string,
    subject: string,
    html: string,
    text: string,
    emailType: 'approval' | 'rejection' | 'expiry_reminder' | 'upcoming_leave' | 'other' = 'other',
    userId?: string,
    leaveRequestId?: string
  ) {
    const supabase = await createClient()
    let emailLogId: string | null = null

    try {
      // Create email log entry
      const { data: logEntry, error: logError } = await supabase
        .from('email_logs')
        .insert({
          recipient: to,
          subject,
          content: html,
          status: 'pending',
          email_type: emailType,
          user_id: userId || null,
          leave_request_id: leaveRequestId || null
        })
        .select('id')
        .single()

      if (logError) {
        console.error('Failed to create email log:', logError)
      } else {
        emailLogId = logEntry.id
      }

      // Send email using Resend
      const result = await ResendEmailService.sendEmail(to, subject, html)

      if (result.success) {
        // Update log as sent
        if (emailLogId) {
          await supabase
            .from('email_logs')
            .update({
              status: 'sent',
              sent_at: new Date().toISOString(),
              metadata: { resend_id: result.data?.id }
            })
            .eq('id', emailLogId)
        }

        console.log('✅ Email sent successfully:', { to, subject })
        return { success: true, data: result.data }
      } else {
        // Update log as failed
        if (emailLogId) {
          await supabase
            .from('email_logs')
            .update({
              status: 'failed',
              error_message: result.error?.message || 'Unknown error'
            })
            .eq('id', emailLogId)
        }

        console.error('❌ Failed to send email:', result.error)
        return { success: false, error: result.error }
      }
    } catch (error) {
      console.error('Failed to send email:', error)

      // Update log as failed if we have the ID
      if (emailLogId) {
        try {
          await supabase
            .from('email_logs')
            .update({
              status: 'failed',
              error_message: error instanceof Error ? error.message : 'Unknown error'
            })
            .eq('id', emailLogId)
        } catch (updateError) {
          console.error('Failed to update email log:', updateError)
        }
      }

      return { success: false, error }
    }
  }

  static async sendLeaveApprovalNotification(requestData: LeaveRequestData) {
    const { user, approver } = requestData

    const subject = `✅ Leave Request Approved - ${requestData.type} leave`

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #22c55e;">Leave Request Approved</h2>

        <p>Hi ${user.full_name},</p>

        <p>Good news! Your leave request has been <strong>approved</strong>.</p>

        <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0;">Leave Details:</h3>
          <ul>
            <li><strong>Type:</strong> ${requestData.type}</li>
            <li><strong>Start Date:</strong> ${new Date(requestData.start_date).toLocaleDateString()}</li>
            <li><strong>End Date:</strong> ${new Date(requestData.end_date).toLocaleDateString()}</li>
            <li><strong>Duration:</strong> ${requestData.working_days} working days</li>
            ${requestData.reason ? `<li><strong>Reason:</strong> ${requestData.reason}</li>` : ''}
          </ul>
        </div>

        ${approver ? `<p><strong>Approved by:</strong> ${approver.full_name}</p>` : ''}

        <p>Enjoy your time off!</p>

        <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
        <p style="font-size: 12px; color: #666;">
          This is an automated notification from the Absensio Leave Management System.
        </p>
      </div>
    `

    const text = `
      Leave Request Approved

      Hi ${user.full_name},

      Your leave request has been approved.

      Leave Details:
      - Type: ${requestData.type}
      - Start Date: ${new Date(requestData.start_date).toLocaleDateString()}
      - End Date: ${new Date(requestData.end_date).toLocaleDateString()}
      - Duration: ${requestData.working_days} working days
      ${requestData.reason ? `- Reason: ${requestData.reason}` : ''}

      ${approver ? `Approved by: ${approver.full_name}` : ''}

      Enjoy your time off!
    `

    return this.sendEmail(user.email, subject, html, text, 'approval', undefined, requestData.id)
  }

  static async sendLeaveRejectionNotification(requestData: LeaveRequestData, rejectionReason?: string) {
    const { user, approver } = requestData

    const subject = `❌ Leave Request Rejected - ${requestData.type} leave`

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #ef4444;">Leave Request Rejected</h2>

        <p>Hi ${user.full_name},</p>

        <p>Unfortunately, your leave request has been <strong>rejected</strong>.</p>

        <div style="background: #fef2f2; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ef4444;">
          <h3 style="margin-top: 0;">Leave Details:</h3>
          <ul>
            <li><strong>Type:</strong> ${requestData.type}</li>
            <li><strong>Start Date:</strong> ${new Date(requestData.start_date).toLocaleDateString()}</li>
            <li><strong>End Date:</strong> ${new Date(requestData.end_date).toLocaleDateString()}</li>
            <li><strong>Duration:</strong> ${requestData.working_days} working days</li>
            ${requestData.reason ? `<li><strong>Reason:</strong> ${requestData.reason}</li>` : ''}
          </ul>

          ${rejectionReason ? `
            <div style="margin-top: 15px;">
              <strong>Rejection Reason:</strong>
              <p style="margin: 5px 0; padding: 10px; background: white; border-radius: 4px;">${rejectionReason}</p>
            </div>
          ` : ''}
        </div>

        ${approver ? `<p><strong>Rejected by:</strong> ${approver.full_name}</p>` : ''}

        <p>Please contact your manager or HR if you have questions about this decision.</p>

        <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
        <p style="font-size: 12px; color: #666;">
          This is an automated notification from the Absensio Leave Management System.
        </p>
      </div>
    `

    const text = `
      Leave Request Rejected

      Hi ${user.full_name},

      Your leave request has been rejected.

      Leave Details:
      - Type: ${requestData.type}
      - Start Date: ${new Date(requestData.start_date).toLocaleDateString()}
      - End Date: ${new Date(requestData.end_date).toLocaleDateString()}
      - Duration: ${requestData.working_days} working days
      ${requestData.reason ? `- Reason: ${requestData.reason}` : ''}

      ${rejectionReason ? `Rejection Reason: ${rejectionReason}` : ''}
      ${approver ? `Rejected by: ${approver.full_name}` : ''}

      Please contact your manager or HR if you have questions.
    `

    return this.sendEmail(user.email, subject, html, text, 'rejection', undefined, requestData.id)
  }

  static async sendLeaveExpiryReminder(requestData: LeaveRequestData) {
    const { user } = requestData

    const subject = `⏰ Leave Reminder - Your leave ends tomorrow`

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #f59e0b;">Leave Ending Tomorrow</h2>

        <p>Hi ${user.full_name},</p>

        <p>This is a friendly reminder that your current leave ends <strong>tomorrow</strong>.</p>

        <div style="background: #fffbeb; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
          <h3 style="margin-top: 0;">Leave Details:</h3>
          <ul>
            <li><strong>Type:</strong> ${requestData.type}</li>
            <li><strong>End Date:</strong> ${new Date(requestData.end_date).toLocaleDateString()}</li>
            <li><strong>Return Date:</strong> ${new Date(new Date(requestData.end_date).getTime() + 24*60*60*1000).toLocaleDateString()}</li>
          </ul>
        </div>

        <p>We hope you've had a great time off! See you back at work.</p>

        <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
        <p style="font-size: 12px; color: #666;">
          This is an automated notification from the Absensio Leave Management System.
        </p>
      </div>
    `

    const text = `
      Leave Ending Tomorrow

      Hi ${user.full_name},

      This is a reminder that your current leave ends tomorrow.

      Leave Details:
      - Type: ${requestData.type}
      - End Date: ${new Date(requestData.end_date).toLocaleDateString()}
      - Return Date: ${new Date(new Date(requestData.end_date).getTime() + 24*60*60*1000).toLocaleDateString()}

      See you back at work!
    `

    return this.sendEmail(user.email, subject, html, text, 'expiry_reminder', undefined, requestData.id)
  }

  static async sendUpcomingLeaveNotification(
    recipients: string[],
    employeeData: { full_name: string, email: string },
    requestData: LeaveRequestData
  ) {
    const daysUntilLeave = Math.ceil(
      (new Date(requestData.start_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
    )

    const subject = `📅 Upcoming Leave - ${employeeData.full_name} in ${daysUntilLeave} days`

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #3b82f6;">Upcoming Team Leave</h2>

        <p>Hi,</p>

        <p><strong>${employeeData.full_name}</strong> has upcoming leave starting in <strong>${daysUntilLeave} days</strong>.</p>

        <div style="background: #eff6ff; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #3b82f6;">
          <h3 style="margin-top: 0;">Leave Details:</h3>
          <ul>
            <li><strong>Employee:</strong> ${employeeData.full_name} (${employeeData.email})</li>
            <li><strong>Type:</strong> ${requestData.type}</li>
            <li><strong>Start Date:</strong> ${new Date(requestData.start_date).toLocaleDateString()}</li>
            <li><strong>End Date:</strong> ${new Date(requestData.end_date).toLocaleDateString()}</li>
            <li><strong>Duration:</strong> ${requestData.working_days} working days</li>
            ${requestData.reason ? `<li><strong>Reason:</strong> ${requestData.reason}</li>` : ''}
          </ul>
        </div>

        <p>Please plan accordingly and ensure any necessary coverage is arranged.</p>

        <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
        <p style="font-size: 12px; color: #666;">
          This is an automated notification from the Absensio Leave Management System.
        </p>
      </div>
    `

    const text = `
      Upcoming Team Leave

      ${employeeData.full_name} has upcoming leave starting in ${daysUntilLeave} days.

      Leave Details:
      - Employee: ${employeeData.full_name} (${employeeData.email})
      - Type: ${requestData.type}
      - Start Date: ${new Date(requestData.start_date).toLocaleDateString()}
      - End Date: ${new Date(requestData.end_date).toLocaleDateString()}
      - Duration: ${requestData.working_days} working days
      ${requestData.reason ? `- Reason: ${requestData.reason}` : ''}

      Please plan accordingly.
    `

    // Send to all recipients
    const promises = recipients.map(email =>
      this.sendEmail(email, subject, html, text, 'upcoming_leave', undefined, requestData.id)
    )

    return Promise.allSettled(promises)
  }
}