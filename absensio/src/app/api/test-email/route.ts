import { NextRequest, NextResponse } from 'next/server'
import { sendEmail, emailTemplates } from '@/lib/email/resend'
import { getUser } from '@/lib/auth/auth-utils'
import { createClient } from '@/lib/supabase/server-typed'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    
    // Check if user is admin (only admins can test emails)
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, email, full_name')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Only admins can test email templates' }, { status: 403 })
    }

    const body = await request.json()
    const { template, recipientEmail } = body

    // Use the admin's email as recipient if not specified
    const to = recipientEmail || profile.email

    let emailData: any = null

    // Generate test data for each template
    switch (template) {
      case 'welcome':
        emailData = emailTemplates.welcome(
          profile.full_name || 'Test User',
          to
        )
        break

      case 'passwordReset':
        emailData = emailTemplates.passwordReset(
          `${process.env.NEXT_PUBLIC_APP_URL}/reset-password?token=test-token-123`
        )
        break

      case 'attendanceReminder':
        emailData = emailTemplates.attendanceReminder(
          profile.full_name || 'Test User'
        )
        break

      case 'monthlyReport':
        emailData = emailTemplates.monthlyReport(
          profile.full_name || 'Test User',
          `${process.env.NEXT_PUBLIC_APP_URL}/reports?test=true`
        )
        break

      case 'leaveRequestSubmitted':
        emailData = emailTemplates.leaveRequestSubmitted({
          employeeName: 'John Doe',
          teamLeaderName: profile.full_name || 'Team Leader',
          type: 'paid',
          startDate: new Date().toISOString().split('T')[0],
          endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          days: 7,
          note: 'Family vacation'
        })
        break

      case 'leaveApproved':
        emailData = emailTemplates.leaveApproved({
          employeeName: profile.full_name || 'Employee',
          approverName: 'Manager Name',
          type: 'paid',
          startDate: new Date().toISOString().split('T')[0],
          endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          days: 7,
          remainingDays: 13
        })
        break

      case 'leaveRejected':
        emailData = emailTemplates.leaveRejected({
          employeeName: profile.full_name || 'Employee',
          approverName: 'Manager Name',
          type: 'paid',
          startDate: new Date().toISOString().split('T')[0],
          endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          days: 7,
          reason: 'Team capacity constraints during this period'
        })
        break

      case 'sickNoteUploaded':
        emailData = emailTemplates.sickNoteUploaded({
          accountantName: profile.full_name || 'Accountant',
          employeeName: 'John Doe',
          startDate: new Date().toISOString().split('T')[0],
          endDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          days: 3,
          fileUrl: `${process.env.NEXT_PUBLIC_APP_URL}/sick-notes/test.pdf`
        })
        break

      case 'dailyAbsenceReport':
        emailData = emailTemplates.dailyAbsenceReport({
          recipientName: profile.full_name || 'Manager',
          date: new Date().toLocaleDateString('bg-BG'),
          absentEmployees: [
            {
              name: 'John Doe',
              team: 'Development',
              type: 'Платен отпуск',
              returnDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
            },
            {
              name: 'Jane Smith',
              team: 'Marketing',
              type: 'Болничен',
              returnDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
            }
          ],
          totalAbsent: 2
        })
        break

      case 'upcomingLeaveReminder':
        emailData = emailTemplates.upcomingLeaveReminder({
          teamLeaderName: profile.full_name || 'Team Leader',
          employeeName: 'John Doe',
          type: 'paid',
          startDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          endDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          daysUntil: 3
        })
        break

      case 'leaveEndingReminder':
        emailData = emailTemplates.leaveEndingReminder({
          employeeName: profile.full_name || 'Employee',
          type: 'paid',
          endDate: new Date().toISOString().split('T')[0],
          returnDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        })
        break

      case 'leaveExpiringReminder':
        emailData = emailTemplates.leaveExpiringReminder({
          employeeName: profile.full_name || 'Employee',
          daysRemaining: 30,
          unusedDays: 8,
          yearEnd: new Date(new Date().getFullYear(), 11, 31).toLocaleDateString('bg-BG')
        })
        break

      default:
        return NextResponse.json({ error: 'Invalid template name' }, { status: 400 })
    }

    // Send the test email
    const result = await sendEmail({
      to,
      ...emailData
    })

    if (!result.success) {
      return NextResponse.json(
        { error: 'Failed to send test email', details: result.error },
        { status: 500 }
      )
    }

    // Log the test email
    await supabase
      .from('email_logs')
      .insert({
        to,
        subject: emailData.subject,
        template,
        status: 'sent',
        metadata: { test: true, sentBy: user.id }
      })

    return NextResponse.json({
      success: true,
      message: `Test email sent successfully to ${to}`,
      template,
      data: result.data
    })

  } catch (error) {
    console.error('Error sending test email:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// GET endpoint to list all available templates
export async function GET(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    
    // Check if user is admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Only admins can view email templates' }, { status: 403 })
    }

    const templates = [
      { name: 'welcome', description: 'Welcome email for new users' },
      { name: 'passwordReset', description: 'Password reset request' },
      { name: 'attendanceReminder', description: 'Daily attendance reminder' },
      { name: 'monthlyReport', description: 'Monthly attendance report' },
      { name: 'leaveRequestSubmitted', description: 'New leave request notification for managers' },
      { name: 'leaveApproved', description: 'Leave request approved notification' },
      { name: 'leaveRejected', description: 'Leave request rejected notification' },
      { name: 'sickNoteUploaded', description: 'Sick note upload notification for accountants' },
      { name: 'dailyAbsenceReport', description: 'Daily absence report for managers' },
      { name: 'upcomingLeaveReminder', description: 'Upcoming leave reminder for team leaders' },
      { name: 'leaveEndingReminder', description: 'Return to work reminder for employees' },
      { name: 'leaveExpiringReminder', description: 'Annual leave expiry reminder' }
    ]

    return NextResponse.json({ templates })

  } catch (error) {
    console.error('Error listing templates:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}