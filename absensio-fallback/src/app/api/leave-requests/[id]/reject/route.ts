import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { EmailService } from '@/lib/email/email-service'
import { calculateWorkingDays } from '@/lib/utils/working-days'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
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

    // Get current leave request with user profile
    const { data: leaveRequest, error: fetchError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(team_id, full_name, email)
      `)
      .eq('id', id)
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
      .eq('id', user.id)
      .single()

    const canReject =
      userProfile?.role === 'admin' ||
      userProfile?.role === 'accountant' ||
      (userProfile?.role === 'team_leader' && userProfile.team_id === leaveRequest.profiles?.team_id)

    if (!canReject) {
      return NextResponse.json(
        { error: 'Insufficient permissions to reject this request' },
        { status: 403 }
      )
    }

    // Get approver info
    const { data: approver } = await supabase
      .from('profiles')
      .select('full_name, email')
      .eq('id', user.id)
      .single()

    // Reject the request
    const { data, error } = await supabase
      .from('leave_requests')
      .update({
        status: 'rejected',
        approver_id: user.id,
        approved_at: null,
        rejection_reason: rejection_reason.trim()
      })
      .eq('id', id)
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email)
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
        const workingDays = calculateWorkingDays(startDate, endDate)

        await EmailService.sendLeaveRejectionNotification({
          id: data.id,
          type: data.type,
          start_date: data.start_date,
          end_date: data.end_date,
          working_days: workingDays,
          status: data.status,
          reason: data.reason,
          user: {
            full_name: data.profiles.full_name,
            email: data.profiles.email
          },
          approver: approver ? {
            full_name: approver.full_name,
            email: approver.email
          } : undefined
        }, data.rejection_reason)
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