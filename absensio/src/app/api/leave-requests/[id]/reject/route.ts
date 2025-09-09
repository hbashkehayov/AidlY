import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import { sendEmail, emailTemplates } from '@/lib/email/resend'
import { calculateWorkingDays } from '@/lib/utils/working-days'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { rejection_reason } = body

    if (!rejection_reason || rejection_reason.trim() === '') {
      return NextResponse.json(
        { error: 'Rejection reason is required' },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    // Get current leave request with user profile
    const { data: leaveRequest, error: fetchError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(team_id, full_name, email)
      `)
      .eq('id', params.id as any)
      .single()

    if (fetchError || !leaveRequest) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    if (leaveRequest.status !== 'pending') {
      return NextResponse.json(
        { error: 'Only pending requests can be rejected' },
        { status: 400 }
      )
    }

    // Sick leaves are auto-approved and shouldn't go through manual rejection
    if (leaveRequest.type === 'sick') {
      return NextResponse.json(
        { error: 'Sick leaves are automatically approved and cannot be rejected' },
        { status: 400 }
      )
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id as any)
      .single()

    const canReject = 
      userProfile?.role as any === 'admin' ||
      (userProfile?.role as any === 'team_leader' && userProfile.team_id as any === leaveRequest.profiles?.team_id as any)

    if (!canReject) {
      return NextResponse.json(
        { error: 'Insufficient permissions to reject this request' },
        { status: 403 }
      )
    }

    // Reject the request
    const { data, error } = await supabase
      .from('leave_requests')
      .update({
        status: 'rejected',
        approver_id: user.id as any,
        approved_at: null,
        rejection_reason: rejection_reason.trim()
      })
      .eq('id', params.id as any)
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email),
        approver:profiles!leave_requests_approver_id_fkey(full_name, email)
      `)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Send email notification to employee
    try {
      if (data && data.profiles) {
        const startDate = new Date(data.start_date)
        const endDate = new Date(data.end_date)
        const days = calculateWorkingDays(startDate, endDate)

        const emailData = emailTemplates.leaveRejected({
          employeeName: (data.profiles as any).full_name || (data.profiles as any).email || 'Employee',
          approverName: (data.approver as any)?.full_name || user.email || 'Approver',
          type: data.type as 'paid' | 'unpaid' | 'sick',
          startDate: data.start_date,
          endDate: data.end_date,
          days,
          reason: data.rejection_reason
        })

        await sendEmail({
          to: (data.profiles as any).email,
          ...emailData
        })
      }
    } catch (emailError) {
      // Log email error but don't fail the rejection
      console.error('Error sending rejection notification email:', emailError)
    }

    return NextResponse.json({ 
      data,
      message: 'Leave request rejected successfully' 
    })
  } catch (error) {
    console.error('Error rejecting leave request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}