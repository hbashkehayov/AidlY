import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import { calculateWorkingDays } from '@/lib/utils/working-days'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { action, request_ids, rejection_reason } = body

    if (!action || !request_ids || !Array.isArray(request_ids) || request_ids.length === 0) {
      return NextResponse.json(
        { error: 'Invalid request: action and request_ids array are required' },
        { status: 400 }
      )
    }

    if (action === 'reject' && (!rejection_reason || rejection_reason.trim() === '')) {
      return NextResponse.json(
        { error: 'Rejection reason is required for bulk rejection' },
        { status: 400 }
      )
    }

    if (!['approve', 'reject'].includes(action)) {
      return NextResponse.json(
        { error: 'Invalid action. Must be "approve" or "reject"' },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    // Get user permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id as any)
      .single()

    if (!userProfile) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 })
    }

    // Get all leave requests to validate permissions
    const { data: leaveRequests, error: fetchError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(team_id, full_name, email, annual_leave_days, used_leave_days)
      `)
      .in('id', request_ids)
      .eq('status', 'pending')

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 })
    }

    if (!leaveRequests || leaveRequests.length === 0) {
      return NextResponse.json(
        { error: 'No pending leave requests found with the provided IDs' },
        { status: 404 }
      )
    }

    // Check permissions for each request
    const unauthorizedRequests = leaveRequests.filter((request: any) => {
      const canManage = 
        userProfile.role as any === 'admin' ||
        (userProfile.role as any === 'team_leader' && userProfile.team_id as any === request.profiles?.team_id as any)
      return !canManage
    })

    if (unauthorizedRequests.length > 0) {
      return NextResponse.json(
        { 
          error: `Insufficient permissions for ${unauthorizedRequests.length} request(s)`,
          unauthorized_ids: unauthorizedRequests.map((r: any) => r.id as any)
        },
        { status: 403 }
      )
    }

    const results = []
    const errors = []

    // Process each request
    for (const leaveRequest of leaveRequests) {
      try {
        if (action === 'approve') {
          // Check team limits for approval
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

            if (team && teamLeaveCount !== null && teamLeaveCount >= team.max_on_leave as any) {
              errors.push({
                request_id: leaveRequest.id as any,
                error: `Team leave limit exceeded for request ${leaveRequest.id as any}`
              })
              continue
            }
          }

          // Update leave balance for paid leave
          if (leaveRequest.type === 'paid') {
            const startDate = new Date(leaveRequest.start_date)
            const endDate = new Date(leaveRequest.end_date)
            const requestedDays = calculateWorkingDays(startDate, endDate)
            
            const profile = leaveRequest.profiles
            const availableDays = profile.annual_leave_days as any - profile.used_leave_days as any

            if (requestedDays > availableDays) {
              errors.push({
                request_id: leaveRequest.id as any,
                error: `Insufficient leave days for request ${leaveRequest.id as any}. Requested: ${requestedDays}, Available: ${availableDays}`
              })
              continue
            }

            // Update leave balance
            const { error: balanceError } = await supabase
              .from('profiles')
              .update({ 
                used_leave_days: profile.used_leave_days as any + requestedDays
              })
              .eq('id', leaveRequest.user_id)

            if (balanceError) {
              errors.push({
                request_id: leaveRequest.id as any,
                error: `Failed to update leave balance: ${balanceError.message}`
              })
              continue
            }
          }

          // Approve the request
          const { data: updatedRequest, error: updateError } = await supabase
            .from('leave_requests')
            .update({
              status: 'approved',
              approver_id: user.id as any,
              approved_at: new Date().toISOString()
            })
            .eq('id', leaveRequest.id as any)
            .select()
            .single()

          if (updateError) {
            errors.push({
              request_id: leaveRequest.id as any,
              error: updateError.message
            })
          } else {
            results.push(updatedRequest)
          }
        } else if (action === 'reject') {
          // Reject the request
          const { data: updatedRequest, error: updateError } = await supabase
            .from('leave_requests')
            .update({
              status: 'rejected',
              approver_id: user.id as any,
              approved_at: null,
              rejection_reason: rejection_reason.trim()
            })
            .eq('id', leaveRequest.id as any)
            .select()
            .single()

          if (updateError) {
            errors.push({
              request_id: leaveRequest.id as any,
              error: updateError.message
            })
          } else {
            results.push(updatedRequest)
          }
        }
      } catch (error) {
        errors.push({
          request_id: leaveRequest.id as any,
          error: `Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`
        })
      }
    }

    return NextResponse.json({
      message: `Bulk ${action} operation completed`,
      successful_count: results.length,
      error_count: errors.length,
      results,
      errors
    })
  } catch (error) {
    console.error('Error in bulk leave request operation:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}