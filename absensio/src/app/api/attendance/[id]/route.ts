import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get attendance record with user profile
    const { data: attendance, error } = await supabase
      .from('attendance')
      .select(`
        *,
        profiles!attendance_user_id_fkey(full_name, email, team_id)
      `)
      .eq('id', id)
      .single()

    if (error || !attendance) {
      return NextResponse.json({ error: 'Attendance record not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canView = 
      attendance.user_id === user.id || // Own attendance
      userProfile?.role === 'admin' || // Admin can view all
      (userProfile?.role === 'team_leader' && userProfile.team_id === attendance.profiles?.team_id) // Team leader can view team's

    if (!canView) {
      return NextResponse.json(
        { error: 'Insufficient permissions to view this attendance record' },
        { status: 403 }
      )
    }

    return NextResponse.json({ data: attendance })
  } catch (error) {
    console.error('Error fetching attendance:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get existing attendance record
    const { data: existingAttendance, error: fetchError } = await supabase
      .from('attendance')
      .select(`
        *,
        profiles!attendance_user_id_fkey(team_id)
      `)
      .eq('id', id)
      .single()

    if (fetchError || !existingAttendance) {
      return NextResponse.json({ error: 'Attendance record not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canEdit = 
      existingAttendance.user_id === user.id || // Own attendance
      userProfile?.role === 'admin' || // Admin can edit all
      (userProfile?.role === 'team_leader' && userProfile.team_id === existingAttendance.profiles?.team_id) // Team leader can edit team's

    if (!canEdit) {
      return NextResponse.json(
        { error: 'Insufficient permissions to edit this attendance record' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { check_in, check_out, status, notes } = body

    // Validate check_in and check_out times if provided
    if (check_in && check_out) {
      const checkInTime = new Date(check_in)
      const checkOutTime = new Date(check_out)
      
      if (checkInTime >= checkOutTime) {
        return NextResponse.json(
          { error: 'Check-out time must be after check-in time' },
          { status: 400 }
        )
      }
    }

    // Validate status if provided
    if (status) {
      const validStatuses = ['present', 'absent', 'late', 'leave']
      if (!validStatuses.includes(status)) {
        return NextResponse.json(
          { error: 'Invalid status. Must be one of: present, absent, late, leave' },
          { status: 400 }
        )
      }
    }

    // Build update object
    const updateData: any = {}
    if (check_in !== undefined) updateData.check_in = check_in
    if (check_out !== undefined) updateData.check_out = check_out
    if (status !== undefined) updateData.status = status
    if (notes !== undefined) updateData.notes = notes

    // Update attendance record
    const { data, error } = await supabase
      .from('attendance')
      .update(updateData)
      .eq('id', id)
      .select(`
        *,
        profiles!attendance_user_id_fkey(full_name, email)
      `)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ 
      data,
      message: 'Attendance record updated successfully' 
    })
  } catch (error) {
    console.error('Error updating attendance:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get existing attendance record
    const { data: existingAttendance, error: fetchError } = await supabase
      .from('attendance')
      .select(`
        *,
        profiles!attendance_user_id_fkey(team_id)
      `)
      .eq('id', id)
      .single()

    if (fetchError || !existingAttendance) {
      return NextResponse.json({ error: 'Attendance record not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canDelete = 
      userProfile?.role === 'admin' || // Only admin can delete attendance records
      (userProfile?.role === 'team_leader' && userProfile.team_id === existingAttendance.profiles?.team_id) // Team leaders can delete their team's records

    if (!canDelete) {
      return NextResponse.json(
        { error: 'Insufficient permissions to delete this attendance record' },
        { status: 403 }
      )
    }

    // Delete attendance record
    const { error } = await supabase
      .from('attendance')
      .delete()
      .eq('id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ 
      message: 'Attendance record deleted successfully' 
    })
  } catch (error) {
    console.error('Error deleting attendance:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}