import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get current leave request with user profile
    const { data: leaveRequest, error: fetchError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(team_id, full_name, email, annual_leave_days, used_leave_days)
      `)
      .eq('id', params.id as any)
      .single()

    if (fetchError || !leaveRequest) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    if (leaveRequest.status !== 'pending') {
      return NextResponse.json(
        { error: 'Only pending requests can be approved' },
        { status: 400 }
      )
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id as any)
      .single()

    const canApprove = 
      userProfile?.role as any === 'admin' ||
      (userProfile?.role as any === 'team_leader' && userProfile.team_id as any === leaveRequest.profiles?.team_id as any)

    if (!canApprove) {
      return NextResponse.json(
        { error: 'Insufficient permissions to approve this request' },
        { status: 403 }
      )
    }

    // Double-check team leave limits
    if (leaveRequest.profiles?.team_id as any) {
      const { data: teamLeaveCount } = await supabase
        .rpc('check_team_leave_limit', {
          p_team_id: leaveRequest.profiles.team_id as any,
          p_start_date: leaveRequest.start_date,
          p_end_date: leaveRequest.end_date,
          p_exclude_user_id: leaveRequest.user_id
        })

      const { data: team } = await supabase
        .from('teams')
        .select('max_on_leave')
        .eq('id', leaveRequest.profiles.team_id as any)
        .single()

      if (team && teamLeaveCount >= team.max_on_leave as any) {
        return NextResponse.json(
          { 
            error: `Team leave limit exceeded. Maximum ${team.max_on_leave as any} people can be on leave during this period.` 
          },
          { status: 400 }
        )
      }
    }

    // Calculate days and update leave balance for paid leave
    if (leaveRequest.type === 'paid') {
      const startDate = new Date(leaveRequest.start_date)
      const endDate = new Date(leaveRequest.end_date)
      const requestedDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))

      // Double-check available days
      const profile = leaveRequest.profiles
      const availableDays = profile.annual_leave_days as any - profile.used_leave_days as any

      if (requestedDays > availableDays) {
        return NextResponse.json(
          { 
            error: `Employee has insufficient leave days. Requested: ${requestedDays}, Available: ${availableDays}` 
          },
          { status: 400 }
        )
      }

      // Update leave balance
      const { error: balanceError } = await supabase
        .from('profiles')
        .update({ 
          used_leave_days: profile.used_leave_days as any + requestedDays
        })
        .eq('id', leaveRequest.user_id)

      if (balanceError) {
        return NextResponse.json({ error: balanceError.message }, { status: 500 })
      }
    }

    // Approve the request
    const { data, error } = await supabase
      .from('leave_requests')
      .update({
        status: 'approved',
        approver_id: user.id as any,
        approved_at: new Date().toISOString()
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

    return NextResponse.json({ 
      data,
      message: 'Leave request approved successfully' 
    })
  } catch (error) {
    console.error('Error approving leave request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}