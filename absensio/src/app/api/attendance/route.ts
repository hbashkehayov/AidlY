import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    
    const userId = searchParams.get('user_id')
    const startDate = searchParams.get('start_date')
    const endDate = searchParams.get('end_date')
    const status = searchParams.get('status')
    const includeUser = searchParams.get('include_user') === 'true'
    const date = searchParams.get('date') // For specific date query
    
    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    let query = supabase
      .from('attendance')
      .select(`
        id,
        user_id,
        date,
        check_in,
        check_out,
        status,
        notes,
        created_at,
        updated_at
        ${includeUser ? ', profiles!attendance_user_id_fkey(full_name, email, team_id)' : ''}
      `)
      .order('date', { ascending: false })

    // Apply role-based filtering
    if (userProfile?.role === 'employee') {
      // Employees can only see their own attendance
      query = query.eq('user_id', user.id as any)
    } else if (userProfile?.role === 'team_leader') {
      // Team leaders can see their team's attendance
      if (userProfile.team_id) {
        const { data: teamMembers } = await supabase
          .from('profiles')
          .select('id')
          .eq('team_id', userProfile.team_id)
        
        const memberIds = teamMembers?.map(m => m.id) || []
        if (memberIds.length > 0) {
          query = query.in('user_id', memberIds)
        } else {
          query = query.eq('user_id', user.id) // No team members, show only own
        }
      } else {
        query = query.eq('user_id', user.id) // No team, show only own
      }
    }
    // Admins can see all attendance (no additional filtering)

    // Apply filters
    if (userId) {
      // Additional permission check for specific user
      if (userProfile?.role === 'employee' && userId !== user.id) {
        return NextResponse.json(
          { error: 'Insufficient permissions to view other users\' attendance' },
          { status: 403 }
        )
      }
      query = query.eq('user_id', userId)
    }
    
    if (date) {
      query = query.eq('date', date)
    } else {
      if (startDate) {
        query = query.gte('date', startDate)
      }
      
      if (endDate) {
        query = query.lte('date', endDate)
      }
    }

    if (status) {
      query = query.eq('status', status)
    }

    const { data, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ data })
  } catch (error) {
    console.error('Error fetching attendance:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const body = await request.json()
    const { user_id, date, check_in, check_out, status = 'present', notes } = body

    // Determine target user
    const targetUserId = user_id || user.id

    // Check permissions for creating attendance for other users
    if (user_id && user_id !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role === 'employee') {
        return NextResponse.json(
          { error: 'Employees can only record their own attendance' },
          { status: 403 }
        )
      }

      if (userProfile?.role === 'team_leader') {
        // Check if target user is in the same team
        const { data: targetProfile } = await supabase
          .from('profiles')
          .select('team_id')
          .eq('id', user_id)
          .single()

        if (targetProfile?.team_id !== userProfile.team_id) {
          return NextResponse.json(
            { error: 'Team leaders can only record attendance for their team members' },
            { status: 403 }
          )
        }
      }
      // Admins can create for anyone
    }

    // Validate required fields
    if (!date) {
      return NextResponse.json(
        { error: 'Date is required' },
        { status: 400 }
      )
    }

    // Validate date format
    const attendanceDate = new Date(date)
    if (isNaN(attendanceDate.getTime())) {
      return NextResponse.json(
        { error: 'Invalid date format' },
        { status: 400 }
      )
    }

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

    // Validate status
    const validStatuses = ['present', 'absent', 'late', 'leave']
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status. Must be one of: present, absent, late, leave' },
        { status: 400 }
      )
    }

    // Check if attendance already exists for this date
    const { data: existingAttendance } = await supabase
      .from('attendance')
      .select('id')
      .eq('user_id', targetUserId)
      .eq('date', date)
      .single()

    if (existingAttendance) {
      return NextResponse.json(
        { error: 'Attendance record already exists for this date' },
        { status: 409 }
      )
    }

    // Create attendance record
    const { data, error } = await supabase
      .from('attendance')
      .insert({
        user_id: targetUserId,
        date,
        check_in: check_in || null,
        check_out: check_out || null,
        status,
        notes: notes || null
      })
      .select(`
        *,
        profiles!attendance_user_id_fkey(full_name, email)
      `)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('Error creating attendance:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}