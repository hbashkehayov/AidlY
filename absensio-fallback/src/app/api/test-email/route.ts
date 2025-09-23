import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { EmailService } from '@/lib/email/email-service'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Check authentication - only admins can test emails
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, email, full_name')
      .eq('id', user.id)
      .single()

    if (!userProfile || userProfile.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const body = await request.json()
    const { testType = 'approval' } = body

    // Create test leave request data
    const testLeaveRequest = {
      id: 'test-' + Date.now(),
      type: 'paid',
      start_date: '2024-12-01',
      end_date: '2024-12-05',
      working_days: 5,
      status: 'approved',
      reason: 'Christmas vacation',
      user: {
        full_name: userProfile.full_name,
        email: userProfile.email
      },
      approver: {
        full_name: 'Test Approver',
        email: userProfile.email
      }
    }

    let result
    switch (testType) {
      case 'approval':
        result = await EmailService.sendLeaveApprovalNotification(testLeaveRequest)
        break
      case 'rejection':
        result = await EmailService.sendLeaveRejectionNotification(
          testLeaveRequest,
          'Test rejection reason for demo purposes'
        )
        break
      case 'expiry':
        result = await EmailService.sendLeaveExpiryReminder(testLeaveRequest)
        break
      case 'upcoming':
        result = await EmailService.sendUpcomingLeaveNotification(
          [userProfile.email],
          testLeaveRequest.user,
          testLeaveRequest
        )
        break
      default:
        return NextResponse.json({ error: 'Invalid test type' }, { status: 400 })
    }

    return NextResponse.json({
      success: true,
      message: `Test ${testType} email sent successfully`,
      result,
      sentTo: userProfile.email
    })
  } catch (error) {
    console.error('Error sending test email:', error)
    return NextResponse.json(
      { error: 'Failed to send test email', details: error.message },
      { status: 500 }
    )
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'Email testing endpoint',
    availableTests: ['approval', 'rejection', 'expiry', 'upcoming'],
    usage: 'POST with { testType: "approval|rejection|expiry|upcoming" }'
  })
}