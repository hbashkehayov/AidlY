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
  }),

  leaveRequestSubmitted: (data: {
    employeeName: string
    teamLeaderName: string
    type: 'paid' | 'unpaid' | 'sick'
    startDate: string
    endDate: string
    days: number
    note?: string
  }) => ({
    subject: 'New Leave Request Requires Your Approval',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #333;">New Leave Request</h1>
        <p>Hi ${data.teamLeaderName},</p>
        <p>${data.employeeName} has submitted a leave request that requires your approval.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #0070f3;">Request Details:</h3>
          <p><strong>Employee:</strong> ${data.employeeName}</p>
          <p><strong>Leave Type:</strong> ${data.type === 'paid' ? 'Платен отпуск' : data.type === 'unpaid' ? 'Неплатен отпуск' : 'Болничен'}</p>
          <p><strong>Period:</strong> ${new Date(data.startDate).toLocaleDateString('bg-BG')} - ${new Date(data.endDate).toLocaleDateString('bg-BG')}</p>
          <p><strong>Duration:</strong> ${data.days} ${data.days === 1 ? 'day' : 'days'}</p>
          ${data.note ? `<p><strong>Note:</strong> ${data.note}</p>` : ''}
        </div>
        
        <p>Please review this request in the system.</p>
        
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard/approvals" 
           style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          Review Request
        </a>
        
        <p style="margin-top: 30px; color: #666; font-size: 12px;">
          This is an automated notification from the Absensio Leave Management System.
        </p>
      </div>
    `,
    text: `Hi ${data.teamLeaderName}, ${data.employeeName} has submitted a leave request (${data.type}) from ${data.startDate} to ${data.endDate} (${data.days} days). Please review at ${process.env.NEXT_PUBLIC_APP_URL}/dashboard/approvals`
  }),

  leaveApproved: (data: {
    employeeName: string
    approverName: string
    type: 'paid' | 'unpaid' | 'sick'
    startDate: string
    endDate: string
    days: number
    remainingDays?: number
  }) => ({
    subject: 'Your Leave Request Has Been Approved',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #d4edda; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
          <h1 style="color: #155724; margin: 0;">✅ Leave Request Approved</h1>
        </div>
        
        <p>Hi ${data.employeeName},</p>
        <p>Good news! Your leave request has been approved by ${data.approverName}.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #0070f3;">Approved Leave Details:</h3>
          <p><strong>Leave Type:</strong> ${data.type === 'paid' ? 'Платен отпуск' : data.type === 'unpaid' ? 'Неплатен отпуск' : 'Болничен'}</p>
          <p><strong>Period:</strong> ${new Date(data.startDate).toLocaleDateString('bg-BG')} - ${new Date(data.endDate).toLocaleDateString('bg-BG')}</p>
          <p><strong>Duration:</strong> ${data.days} ${data.days === 1 ? 'day' : 'days'}</p>
          ${data.remainingDays !== undefined ? `<p><strong>Your Remaining Annual Leave:</strong> ${data.remainingDays} days</p>` : ''}
        </div>
        
        <div style="background-color: #e8f4ff; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #0070f3;">
          <p style="margin: 0;"><strong>Important Reminders:</strong></p>
          <ul style="margin: 10px 0 0 0;">
            <li>Please ensure all pending work is handed over before your leave</li>
            <li>Set up an out-of-office email response</li>
            <li>Inform your team members about your absence</li>
          </ul>
        </div>
        
        <p>You can download your approved leave document from your dashboard.</p>
        
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard/my-leaves" 
           style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          View My Leaves
        </a>
        
        <p style="margin-top: 30px; color: #666; font-size: 12px;">
          This is an automated notification from the Absensio Leave Management System.
        </p>
      </div>
    `,
    text: `Hi ${data.employeeName}, your leave request (${data.type}) from ${data.startDate} to ${data.endDate} has been approved by ${data.approverName}. ${data.remainingDays !== undefined ? `You have ${data.remainingDays} annual leave days remaining.` : ''}`
  }),

  leaveExpiringReminder: (data: {
    employeeName: string
    daysRemaining: number
    unusedDays: number
    yearEnd: string
  }) => ({
    subject: 'Reminder: Your Annual Leave Days Are Expiring Soon',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #ffc107;">
          <h1 style="color: #856404; margin: 0;">⏰ Annual Leave Expiring Soon</h1>
        </div>
        
        <p>Hi ${data.employeeName},</p>
        <p>This is a friendly reminder that you have <strong>${data.unusedDays} unused annual leave days</strong> that will expire on ${data.yearEnd}.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #ffc107;">Leave Balance Summary:</h3>
          <p><strong>Unused Leave Days:</strong> ${data.unusedDays} days</p>
          <p><strong>Days Until Expiry:</strong> ${data.daysRemaining} days</p>
          <p><strong>Expiry Date:</strong> ${data.yearEnd}</p>
        </div>
        
        <div style="background-color: #e8f4ff; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 0;"><strong>Don't lose your leave days!</strong></p>
          <p style="margin-top: 10px;">Plan your time off now to make the most of your remaining annual leave. Remember to coordinate with your team and submit your leave requests in advance.</p>
        </div>
        
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard/request-leave" 
           style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          Request Leave Now
        </a>
        
        <p style="margin-top: 30px; color: #666; font-size: 12px;">
          This is an automated reminder from the Absensio Leave Management System.
        </p>
      </div>
    `,
    text: `Hi ${data.employeeName}, you have ${data.unusedDays} unused annual leave days that will expire on ${data.yearEnd} (${data.daysRemaining} days remaining). Visit ${process.env.NEXT_PUBLIC_APP_URL}/dashboard/request-leave to plan your time off.`
  }),

  upcomingLeaveReminder: (data: {
    teamLeaderName: string
    employeeName: string
    type: 'paid' | 'unpaid' | 'sick'
    startDate: string
    endDate: string
    daysUntil: number
  }) => ({
    subject: `Upcoming Leave: ${data.employeeName} starts leave in ${data.daysUntil} days`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #d1ecf1; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #0c5460;">
          <h1 style="color: #0c5460; margin: 0;">📅 Upcoming Team Leave</h1>
        </div>
        
        <p>Hi ${data.teamLeaderName},</p>
        <p>This is a reminder that <strong>${data.employeeName}</strong> will be on leave starting in <strong>${data.daysUntil} days</strong>.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #0070f3;">Leave Details:</h3>
          <p><strong>Team Member:</strong> ${data.employeeName}</p>
          <p><strong>Leave Type:</strong> ${data.type === 'paid' ? 'Платен отпуск' : data.type === 'unpaid' ? 'Неплатен отпуск' : 'Болничен'}</p>
          <p><strong>Period:</strong> ${new Date(data.startDate).toLocaleDateString('bg-BG')} - ${new Date(data.endDate).toLocaleDateString('bg-BG')}</p>
          <p><strong>Starts In:</strong> ${data.daysUntil} ${data.daysUntil === 1 ? 'day' : 'days'}</p>
        </div>
        
        <div style="background-color: #e8f4ff; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 0;"><strong>Action Items:</strong></p>
          <ul style="margin: 10px 0 0 0;">
            <li>Ensure work handover is completed</li>
            <li>Review and redistribute critical tasks</li>
            <li>Update team calendar and project timelines</li>
            <li>Inform relevant stakeholders if needed</li>
          </ul>
        </div>
        
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard/calendar" 
           style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          View Team Calendar
        </a>
        
        <p style="margin-top: 30px; color: #666; font-size: 12px;">
          This is an automated reminder from the Absensio Leave Management System.
        </p>
      </div>
    `,
    text: `Hi ${data.teamLeaderName}, ${data.employeeName} will be on ${data.type} leave from ${data.startDate} to ${data.endDate} (starting in ${data.daysUntil} days). Please ensure proper work handover and task redistribution.`
  }),

  sickNoteUploaded: (data: {
    accountantName: string
    employeeName: string
    startDate: string
    endDate: string
    days?: number
    fileUrl?: string
  }) => ({
    subject: `New Sick Note Uploaded - ${data.employeeName}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #d1ecf1; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #0c5460;">
          <h1 style="color: #0c5460; margin: 0;">🏥 New Sick Note Uploaded</h1>
        </div>
        
        <p>Hi ${data.accountantName},</p>
        <p>A new sick note has been uploaded to the system.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #0070f3;">Sick Note Details:</h3>
          <p><strong>Employee:</strong> ${data.employeeName}</p>
          <p><strong>Period:</strong> ${new Date(data.startDate).toLocaleDateString('bg-BG')} - ${new Date(data.endDate).toLocaleDateString('bg-BG')}</p>
          <p><strong>Duration:</strong> ${data.days || 'N/A'} days</p>
          ${data.fileUrl ? `<p><strong>Document:</strong> <a href="${data.fileUrl}" style="color: #0070f3;">View Sick Note</a></p>` : ''}
        </div>
        
        <div style="background-color: #e8f4ff; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 0;"><strong>Required Actions:</strong></p>
          <ul style="margin: 10px 0 0 0;">
            <li>Review the uploaded sick note document</li>
            <li>Verify the dates match the system records</li>
            <li>Process for payroll adjustments if needed</li>
            <li>File the document according to company policy</li>
          </ul>
        </div>
        
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard/sick-notes" 
           style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          View All Sick Notes
        </a>
        
        <p style="margin-top: 30px; color: #666; font-size: 12px;">
          This is an automated notification from the Absensio Leave Management System.
        </p>
      </div>
    `,
    text: `Hi ${data.accountantName}, a new sick note has been uploaded by ${data.employeeName} for the period ${data.startDate} to ${data.endDate}. Please review at ${process.env.NEXT_PUBLIC_APP_URL}/dashboard/sick-notes`
  }),

  dailyAbsenceReport: (data: {
    recipientName: string
    date: string
    absentEmployees: Array<{
      name: string
      team: string
      type: string
      returnDate: string
    }>
    totalAbsent: number
  }) => ({
    subject: `Daily Absence Report - ${data.date} (${data.totalAbsent} absent)`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #e7f3ff; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
          <h1 style="color: #004085; margin: 0;">📊 Daily Absence Report</h1>
          <p style="margin: 5px 0 0 0; color: #004085;">${data.date}</p>
        </div>
        
        <p>Hi ${data.recipientName},</p>
        <p>Here's today's absence report for your review.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #0070f3;">Summary:</h3>
          <p><strong>Total Employees Absent:</strong> ${data.totalAbsent}</p>
        </div>
        
        ${data.absentEmployees.length > 0 ? `
        <div style="margin: 20px 0;">
          <h3 style="color: #333;">Employees Currently Absent:</h3>
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr style="background-color: #f0f0f0;">
                <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Employee</th>
                <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Team</th>
                <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Leave Type</th>
                <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Returns</th>
              </tr>
            </thead>
            <tbody>
              ${data.absentEmployees.map(emp => `
              <tr>
                <td style="padding: 8px; border-bottom: 1px solid #eee;">${emp.name}</td>
                <td style="padding: 8px; border-bottom: 1px solid #eee;">${emp.team}</td>
                <td style="padding: 8px; border-bottom: 1px solid #eee;">${emp.type}</td>
                <td style="padding: 8px; border-bottom: 1px solid #eee;">${new Date(emp.returnDate).toLocaleDateString('bg-BG')}</td>
              </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ` : `
        <div style="background-color: #d4edda; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 0; color: #155724;">✅ All employees are present today!</p>
        </div>
        `}
        
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard/reports" 
           style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          View Full Report
        </a>
        
        <p style="margin-top: 30px; color: #666; font-size: 12px;">
          This is an automated daily report from the Absensio Leave Management System.
        </p>
      </div>
    `,
    text: `Hi ${data.recipientName}, today's absence report (${data.date}): ${data.totalAbsent} employees are absent. ${data.absentEmployees.map(emp => `${emp.name} (${emp.team}) - ${emp.type}, returns ${emp.returnDate}`).join('; ')}`
  }),

  leaveEndingReminder: (data: {
    employeeName: string
    type: 'paid' | 'unpaid' | 'sick'
    endDate: string
    returnDate: string
  }) => ({
    subject: 'Your Leave Ends Tomorrow - Return to Work Reminder',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #e8f4ff; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #0070f3;">
          <h1 style="color: #0070f3; margin: 0;">🏢 Return to Work Tomorrow</h1>
        </div>
        
        <p>Hi ${data.employeeName},</p>
        <p>This is a friendly reminder that your leave period ends tomorrow and you're expected back at work on <strong>${new Date(data.returnDate).toLocaleDateString('bg-BG')}</strong>.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #0070f3;">Leave Details:</h3>
          <p><strong>Leave Type:</strong> ${data.type === 'paid' ? 'Платен отпуск' : data.type === 'unpaid' ? 'Неплатен отпуск' : 'Болничен'}</p>
          <p><strong>Last Day of Leave:</strong> ${new Date(data.endDate).toLocaleDateString('bg-BG')}</p>
          <p><strong>Return Date:</strong> ${new Date(data.returnDate).toLocaleDateString('bg-BG')}</p>
        </div>
        
        <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ffc107;">
          <p style="margin: 0;"><strong>Return to Work Checklist:</strong></p>
          <ul style="margin: 10px 0 0 0;">
            <li>Check your email for any urgent messages</li>
            <li>Review your calendar and upcoming meetings</li>
            <li>Connect with your team for project updates</li>
            <li>Prepare for any pending tasks or deadlines</li>
          </ul>
        </div>
        
        <p>We hope you had a restful leave and look forward to having you back!</p>
        
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard" 
           style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          Access Dashboard
        </a>
        
        <p style="margin-top: 30px; color: #666; font-size: 12px;">
          This is an automated reminder from the Absensio Leave Management System.
        </p>
      </div>
    `,
    text: `Hi ${data.employeeName}, your ${data.type} leave ends tomorrow (${data.endDate}). You're expected back at work on ${data.returnDate}. Please check your email and calendar for any updates during your absence.`
  }),

  leaveRejected: (data: {
    employeeName: string
    approverName: string
    type: 'paid' | 'unpaid' | 'sick'
    startDate: string
    endDate: string
    days: number
    reason?: string
  }) => ({
    subject: 'Your Leave Request Has Been Rejected',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #f8d7da; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
          <h1 style="color: #721c24; margin: 0;">❌ Leave Request Rejected</h1>
        </div>
        
        <p>Hi ${data.employeeName},</p>
        <p>Unfortunately, your leave request has been rejected by ${data.approverName}.</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #dc3545;">Rejected Request Details:</h3>
          <p><strong>Leave Type:</strong> ${data.type === 'paid' ? 'Платен отпуск' : data.type === 'unpaid' ? 'Неплатен отпуск' : 'Болничен'}</p>
          <p><strong>Requested Period:</strong> ${new Date(data.startDate).toLocaleDateString('bg-BG')} - ${new Date(data.endDate).toLocaleDateString('bg-BG')}</p>
          <p><strong>Duration:</strong> ${data.days} ${data.days === 1 ? 'day' : 'days'}</p>
          ${data.reason ? `
          <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #ddd;">
            <p><strong>Reason for Rejection:</strong></p>
            <p style="color: #721c24; background-color: #fff; padding: 10px; border-radius: 4px;">${data.reason}</p>
          </div>
          ` : ''}
        </div>
        
        <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #ffc107;">
          <p style="margin: 0;"><strong>What you can do:</strong></p>
          <ul style="margin: 10px 0 0 0;">
            <li>Contact your team leader to discuss alternative dates</li>
            <li>Submit a new leave request with different dates</li>
            <li>Check the team calendar for available periods</li>
          </ul>
        </div>
        
        <p>If you have questions about this decision, please contact your team leader or HR department.</p>
        
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard/calendar" 
           style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                  color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
          View Team Calendar
        </a>
        
        <p style="margin-top: 30px; color: #666; font-size: 12px;">
          This is an automated notification from the Absensio Leave Management System.
        </p>
      </div>
    `,
    text: `Hi ${data.employeeName}, your leave request (${data.type}) from ${data.startDate} to ${data.endDate} has been rejected by ${data.approverName}. ${data.reason ? `Reason: ${data.reason}` : ''} Please contact your team leader for more information.`
  })
}