import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import { calculateWorkingDays } from '@/lib/utils/working-days'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const { data, error } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email, team_id),
        approver:profiles!leave_requests_approver_id_fkey(full_name, email)
      `)
      .eq('id', params.id as any)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    if (!data) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    return NextResponse.json({ data })
  } catch (error) {
    console.error('Error fetching leave request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { status, rejection_reason, note, type, start_date, end_date } = body

    const supabase = await createClient()

    // Get current leave request
    const { data: currentRequest, error: fetchError } = await supabase
      .from('leave_requests')
      .select('*, profiles!leave_requests_user_id_fkey(team_id)')
      .eq('id', params.id as any)
      .single()

    if (fetchError || !currentRequest) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    // Check permissions based on action type
    if (status === 'approved' || status === 'rejected') {
      // This is an approval/rejection action
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id as any)
        .single()

      const canApprove = 
        userProfile?.role as any === 'admin' ||
        (userProfile?.role as any === 'team_leader' && userProfile.team_id as any === currentRequest.profiles?.team_id as any)

      if (!canApprove) {
        return NextResponse.json(
          { error: 'Insufficient permissions to approve/reject this request' },
          { status: 403 }
        )
      }

      // For rejections, require a reason
      if (status === 'rejected' && !rejection_reason) {
        return NextResponse.json(
          { error: 'Rejection reason is required' },
          { status: 400 }
        )
      }

      // Update leave balance for approved paid leave
      if (status === 'approved' && currentRequest.type === 'paid') {
        const startDate = new Date(currentRequest.start_date)
        const endDate = new Date(currentRequest.end_date)
        const requestedDays = calculateWorkingDays(startDate, endDate)

        const { error: balanceError } = await supabase
          .from('profiles')
          .update({ 
            used_leave_days: supabase.sql`used_leave_days + ${requestedDays}`
          })
          .eq('id', currentRequest.user_id)

        if (balanceError) {
          return NextResponse.json({ error: balanceError.message }, { status: 500 })
        }
      }

      // Update the request
      const { data, error } = await supabase
        .from('leave_requests')
        .update({
          status,
          approver_id: user.id as any,
          approved_at: status === 'approved' ? new Date().toISOString() : null,
          rejection_reason: status === 'rejected' ? rejection_reason : null
        })
        .eq('id', params.id as any)
        .select()
        .single()

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }

      return NextResponse.json({ data })
    } else {
      // This is a regular update (employee editing their own request)
      if (currentRequest.user_id !== user.id as any) {
        return NextResponse.json(
          { error: 'Can only edit your own leave requests' },
          { status: 403 }
        )
      }

      if (currentRequest.status !== 'pending') {
        return NextResponse.json(
          { error: 'Cannot edit non-pending leave requests' },
          { status: 400 }
        )
      }

      // Validate dates if they're being updated
      if (start_date && end_date) {
        const startDate = new Date(start_date)
        const endDate = new Date(end_date)
        
        if (startDate >= endDate) {
          return NextResponse.json(
            { error: 'End date must be after start date' },
            { status: 400 }
          )
        }

        if (startDate < new Date()) {
          return NextResponse.json(
            { error: 'Cannot request leave for past dates' },
            { status: 400 }
          )
        }
      }

      // Update the request
      const updateData: any = {}
      if (type) updateData.type = type
      if (start_date) updateData.start_date = start_date
      if (end_date) updateData.end_date = end_date
      if (note !== undefined) updateData.note = note

      const { data, error } = await supabase
        .from('leave_requests')
        .update(updateData)
        .eq('id', params.id as any)
        .select()
        .single()

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }

      return NextResponse.json({ data })
    }
  } catch (error) {
    console.error('Error updating leave request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get current leave request
    const { data: currentRequest, error: fetchError } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('id', params.id as any)
      .single()

    if (fetchError || !currentRequest) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id as any)
      .single()

    const canDelete = 
      currentRequest.user_id === user.id as any || // Own request
      userProfile?.role as any === 'admin' // Admin can delete any

    if (!canDelete) {
      return NextResponse.json(
        { error: 'Insufficient permissions to delete this request' },
        { status: 403 }
      )
    }

    // Can only delete pending requests or own requests
    if (currentRequest.status !== 'pending' && currentRequest.user_id !== user.id as any) {
      return NextResponse.json(
        { error: 'Can only delete pending requests' },
        { status: 400 }
      )
    }

    // If deleting an approved paid leave request, restore leave balance
    if (currentRequest.status === 'approved' && currentRequest.type === 'paid') {
      const startDate = new Date(currentRequest.start_date)
      const endDate = new Date(currentRequest.end_date)
      const requestedDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))

      await supabase
        .from('profiles')
        .update({ 
          used_leave_days: supabase.sql`used_leave_days - ${requestedDays}`
        })
        .eq('id', currentRequest.user_id)
    }

    // Delete the request
    const { error } = await supabase
      .from('leave_requests')
      .delete()
      .eq('id', params.id as any)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ message: 'Leave request deleted successfully' })
  } catch (error) {
    console.error('Error deleting leave request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}