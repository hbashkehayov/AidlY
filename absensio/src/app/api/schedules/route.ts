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
    const dayOfWeek = searchParams.get('day_of_week')
    const includeUser = searchParams.get('include_user') === 'true'
    const activeOnly = searchParams.get('active_only') !== 'false' // Default to true
    
    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    let query = supabase
      .from('schedules')
      .select(`
        id,
        user_id,
        day_of_week,
        start_time,
        end_time,
        is_active,
        created_at,
        updated_at
        ${includeUser ? ', profiles!schedules_user_id_fkey(full_name, email, team_id)' : ''}
      `)
      .order('day_of_week', { ascending: true })

    // Apply role-based filtering
    if (userProfile?.role === 'employee') {
      // Employees can only see their own schedules
      query = query.eq('user_id', user.id as any)
    } else if (userProfile?.role === 'team_leader') {
      // Team leaders can see their team's schedules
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
    // Admins can see all schedules (no additional filtering)

    // Apply filters
    if (userId) {
      // Additional permission check for specific user
      if (userProfile?.role === 'employee' && userId !== user.id) {
        return NextResponse.json(
          { error: 'Insufficient permissions to view other users\' schedules' },
          { status: 403 }
        )
      }
      query = query.eq('user_id', userId)
    }
    
    if (dayOfWeek !== null && dayOfWeek !== undefined) {
      const day = parseInt(dayOfWeek)
      if (day >= 0 && day <= 6) {
        query = query.eq('day_of_week', day)
      }
    }

    if (activeOnly) {
      query = query.eq('is_active', true)
    }

    const { data, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Group schedules by user if multiple users are returned
    const groupedData = (data || []).reduce((acc: any, schedule: any) => {
      const userId = schedule.user_id
      if (!acc[userId]) {
        acc[userId] = {
          user_id: userId,
          user: schedule.profiles || null,
          schedules: []
        }
      }
      acc[userId].schedules.push({
        id: schedule.id,
        day_of_week: schedule.day_of_week,
        start_time: schedule.start_time,
        end_time: schedule.end_time,
        is_active: schedule.is_active,
        created_at: schedule.created_at,
        updated_at: schedule.updated_at
      })
      return acc
    }, {})

    // If querying for a specific user, return flat schedule array
    if (userId) {
      return NextResponse.json({ data: data || [] })
    }

    // Otherwise return grouped by user
    return NextResponse.json({ data: Object.values(groupedData) })
  } catch (error) {
    console.error('Error fetching schedules:', error)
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
    const { user_id, day_of_week, start_time, end_time, is_active = true } = body

    // Determine target user
    const targetUserId = user_id || user.id

    // Check permissions for creating schedules for other users
    if (user_id && user_id !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role === 'employee') {
        return NextResponse.json(
          { error: 'Employees can only create their own schedules' },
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
            { error: 'Team leaders can only create schedules for their team members' },
            { status: 403 }
          )
        }
      }
      // Admins can create for anyone
    }

    // Validate required fields
    if (day_of_week === undefined || day_of_week === null || !start_time || !end_time) {
      return NextResponse.json(
        { error: 'Missing required fields: day_of_week, start_time, end_time' },
        { status: 400 }
      )
    }

    // Validate day_of_week (0 = Sunday, 6 = Saturday)
    if (day_of_week < 0 || day_of_week > 6) {
      return NextResponse.json(
        { error: 'day_of_week must be between 0 (Sunday) and 6 (Saturday)' },
        { status: 400 }
      )
    }

    // Validate time format and logic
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

    // Check if schedule already exists for this user and day
    const { data: existingSchedule } = await supabase
      .from('schedules')
      .select('id')
      .eq('user_id', targetUserId as any)
      .eq('day_of_week', day_of_week)
      .single()

    if (existingSchedule) {
      return NextResponse.json(
        { error: 'Schedule already exists for this day. Use PUT to update.' },
        { status: 409 }
      )
    }

    // Create schedule
    const { data, error } = await supabase
      .from('schedules')
      .insert({
        user_id: targetUserId,
        day_of_week,
        start_time,
        end_time,
        is_active
      })
      .select(`
        *,
        profiles!schedules_user_id_fkey(full_name, email)
      `)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('Error creating schedule:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}