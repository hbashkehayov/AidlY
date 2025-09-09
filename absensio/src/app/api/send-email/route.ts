import { NextRequest, NextResponse } from 'next/server'
import { sendEmail, emailTemplates } from '@/lib/email/resend'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(request: NextRequest) {
  try {
    // Check for service role key (for Edge Functions) or user authentication
    const authHeader = request.headers.get('authorization')
    const isServiceRole = authHeader?.includes(process.env.SUPABASE_SERVICE_ROLE_KEY || '')
    
    if (!isServiceRole) {
      // Verify user authentication for regular requests
      const user = await getUser()
      if (!user) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        )
      }
    }

    const body = await request.json()
    const { template, to, data } = body

    let emailContent
    
    switch (template) {
      case 'welcome':
        emailContent = emailTemplates.welcome(data.name, data.email)
        break
      case 'passwordReset':
        emailContent = emailTemplates.passwordReset(data.resetLink)
        break
      case 'attendanceReminder':
        emailContent = emailTemplates.attendanceReminder(data.name)
        break
      case 'monthlyReport':
        emailContent = emailTemplates.monthlyReport(data.name, data.reportUrl)
        break
      case 'upcomingLeaveReminder':
        emailContent = emailTemplates.upcomingLeaveReminder(data)
        break
      case 'leaveEndingReminder':
        emailContent = emailTemplates.leaveEndingReminder(data)
        break
      case 'leaveExpiringReminder':
        emailContent = emailTemplates.leaveExpiringReminder(data)
        break
      case 'sickNoteUploaded':
        emailContent = emailTemplates.sickNoteUploaded(data)
        break
      case 'dailyAbsenceReport':
        emailContent = emailTemplates.dailyAbsenceReport(data)
        break
      default:
        // Custom email
        emailContent = {
          subject: body.subject,
          html: body.html,
          text: body.text
        }
    }

    const result = await sendEmail({
      to,
      ...emailContent
    })

    if (!result.success) {
      return NextResponse.json(
        { error: 'Failed to send email', details: result.error },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('Error in send-email API:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}