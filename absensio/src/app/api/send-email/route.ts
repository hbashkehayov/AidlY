import { NextRequest, NextResponse } from 'next/server'
import { sendEmail, emailTemplates } from '@/lib/email/resend'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(request: NextRequest) {
  try {
    // Verify authentication
    const user = await getUser()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { type, to, data } = body

    let emailContent
    
    switch (type) {
      case 'welcome':
        emailContent = emailTemplates.welcome(data.name, data.email as any)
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