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

    // Get schedule with user profile
    const { data: schedule, error } = await supabase
      .from('schedules')
      .select(`
        *,
        profiles!schedules_user_id_fkey(full_name, email, team_id)
      `)
      .eq('id', id)
      .single()

    if (error || !schedule) {
      return NextResponse.json({ error: 'Schedule not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canView = 
      schedule.user_id === user.id || // Own schedule
      userProfile?.role === 'admin' || // Admin can view all
      (userProfile?.role === 'team_leader' && userProfile.team_id === schedule.profiles?.team_id) // Team leader can view team's

    if (!canView) {
      return NextResponse.json(
        { error: 'Insufficient permissions to view this schedule' },
        { status: 403 }
      )
    }

    return NextResponse.json({ data: schedule })
  } catch (error) {
    console.error('Error fetching schedule:', error)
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

    // Get existing schedule
    const { data: existingSchedule, error: fetchError } = await supabase
      .from('schedules')
      .select(`
        *,
        profiles!schedules_user_id_fkey(team_id)
      `)
      .eq('id', id)
      .single()

    if (fetchError || !existingSchedule) {
      return NextResponse.json({ error: 'Schedule not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canEdit = 
      existingSchedule.user_id === user.id || // Own schedule
      userProfile?.role === 'admin' || // Admin can edit all
      (userProfile?.role === 'team_leader' && userProfile.team_id === existingSchedule.profiles?.team_id) // Team leader can edit team's

    if (!canEdit) {
      return NextResponse.json(
        { error: 'Insufficient permissions to edit this schedule' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { start_time, end_time, is_active } = body

    // Validate time logic if times are being updated
    if (start_time && end_time) {
      const startTime = new Date(`2024-01-01 ${start_time}`)
      const endTime = new Date(`2024-01-01 ${end_time}`)
      
      if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
        return NextResponse.json(
          { error: 'Invalid time format. Use HH:MM format (e.g., "09:00")' },
          { status: 400 }
        )
      }

      if (startTime >= endTime) {
        return NextResponse.json(
          { error: 'End time must be after start time' },
          { status: 400 }
        )
      }
    }

    // Build update object
    const updateData: any = {}
    if (start_time !== undefined) updateData.start_time = start_time
    if (end_time !== undefined) updateData.end_time = end_time
    if (is_active !== undefined) updateData.is_active = is_active

    // Update schedule
    const { data, error } = await supabase
      .from('schedules')
      .update(updateData)
      .eq('id', id)
      .select(`
        *,
        profiles!schedules_user_id_fkey(full_name, email)
      `)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ 
      data,
      message: 'Schedule updated successfully' 
    })
  } catch (error) {
    console.error('Error updating schedule:', error)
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

    // Get existing schedule
    const { data: existingSchedule, error: fetchError } = await supabase
      .from('schedules')
      .select(`
        *,
        profiles!schedules_user_id_fkey(team_id)
      `)
      .eq('id', id)
      .single()

    if (fetchError || !existingSchedule) {
      return NextResponse.json({ error: 'Schedule not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canDelete = 
      userProfile?.role === 'admin' || // Admin can delete all
      (userProfile?.role === 'team_leader' && userProfile.team_id === existingSchedule.profiles?.team_id) // Team leader can delete team's

    // Note: Employees cannot delete their own schedules - only admins and team leaders can manage schedules
    if (!canDelete) {
      return NextResponse.json(
        { error: 'Insufficient permissions to delete this schedule' },
        { status: 403 }
      )
    }

    // Delete schedule
    const { error } = await supabase
      .from('schedules')
      .delete()
      .eq('id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ 
      message: 'Schedule deleted successfully' 
    })
  } catch (error) {
    console.error('Error deleting schedule:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}