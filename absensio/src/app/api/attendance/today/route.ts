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
    
    const teamId = searchParams.get('team_id')
    const includeUser = searchParams.get('include_user') !== 'false' // Default to true
    
    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const today = new Date().toISOString().split('T')[0]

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
      .eq('date', today)
      .order('created_at', { ascending: false })

    // Apply role-based filtering
    if (userProfile?.role === 'employee') {
      // Employees can only see their own attendance
      query = query.eq('user_id', user.id as any)
    } else if (userProfile?.role === 'team_leader') {
      // Team leaders can see their team's attendance
      const targetTeamId = teamId || userProfile.team_id
      
      if (targetTeamId) {
        const { data: teamMembers } = await supabase
          .from('profiles')
          .select('id')
          .eq('team_id', targetTeamId)
        
        const memberIds = teamMembers?.map(m => m.id) || []
        if (memberIds.length > 0) {
          query = query.in('user_id', memberIds)
        } else {
          query = query.eq('user_id', user.id) // No team members, show only own
        }
      } else {
        query = query.eq('user_id', user.id) // No team, show only own
      }
    } else if (userProfile?.role === 'admin') {
      // Admins can see all or filter by team
      if (teamId) {
        const { data: teamMembers } = await supabase
          .from('profiles')
          .select('id')
          .eq('team_id', teamId as any)
        
        const memberIds = teamMembers?.map(m => m.id) || []
        if (memberIds.length > 0) {
          query = query.in('user_id', memberIds)
        }
      }
      // If no teamId specified for admin, show all (no additional filtering)
    }

    const { data: attendance, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Calculate summary statistics
    const summary = {
      total_records: attendance?.length || 0,
      present: attendance?.filter(a => a.status === 'present').length || 0,
      absent: attendance?.filter(a => a.status === 'absent').length || 0,
      late: attendance?.filter(a => a.status === 'late').length || 0,
      on_leave: attendance?.filter(a => a.status === 'leave').length || 0,
      clocked_in: attendance?.filter(a => a.check_in && !a.check_out).length || 0,
      completed_day: attendance?.filter(a => a.check_in && a.check_out).length || 0
    }

    return NextResponse.json({ 
      data: attendance || [],
      summary,
      date: today
    })
  } catch (error) {
    console.error('Error fetching today\'s attendance:', error)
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
    const { action, user_id, notes } = body

    if (!action || !['clock_in', 'clock_out'].includes(action)) {
      return NextResponse.json(
        { error: 'Invalid action. Must be "clock_in" or "clock_out"' },
        { status: 400 }
      )
    }

    // Determine target user
    const targetUserId = user_id || user.id

    // Check permissions
    if (user_id && user_id !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role !== 'admin' && userProfile?.role !== 'team_leader') {
        return NextResponse.json(
          { error: 'Only admins and team leaders can perform actions for other users' },
          { status: 403 }
        )
      }

      if (userProfile?.role === 'team_leader') {
        const { data: targetProfile } = await supabase
          .from('profiles')
          .select('team_id')
          .eq('id', user_id)
          .single()

        if (targetProfile?.team_id !== userProfile.team_id) {
          return NextResponse.json(
            { error: 'Team leaders can only perform actions for their team members' },
            { status: 403 }
          )
        }
      }
    }

    const today = new Date().toISOString().split('T')[0]
    const now = new Date().toISOString()

    if (action === 'clock_in') {
      // Delegate to clock-in endpoint logic
      const clockInRequest = new NextRequest(request.url.replace('/today', '/clock-in'), {
        method: 'POST',
        body: JSON.stringify({ user_id: targetUserId, notes })
      })
      
      // We'll inline the clock-in logic here for simplicity
      const { data: existingAttendance } = await supabase
        .from('attendance')
        .select('id, check_in')
        .eq('user_id', targetUserId)
        .eq('date', today)
        .single()

      if (existingAttendance?.check_in) {
        return NextResponse.json(
          { error: 'Already clocked in for today' },
          { status: 400 }
        )
      }

      let data, error

      if (existingAttendance) {
        ({ data, error } = await supabase
          .from('attendance')
          .update({
            check_in: now,
            status: 'present',
            notes: notes || null
          })
          .eq('id', existingAttendance.id)
          .select(`
            *,
            profiles!attendance_user_id_fkey(full_name, email)
          `)
          .single())
      } else {
        ({ data, error } = await supabase
          .from('attendance')
          .insert({
            user_id: targetUserId,
            date: today,
            check_in: now,
            status: 'present',
            notes: notes || null
          })
          .select(`
            *,
            profiles!attendance_user_id_fkey(full_name, email)
          `)
          .single())
      }

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }

      return NextResponse.json({ 
        data,
        message: 'Clocked in successfully' 
      })
    } else {
      // clock_out logic
      const { data: todaysAttendance } = await supabase
        .from('attendance')
        .select('id, check_in, check_out, notes')
        .eq('user_id', targetUserId)
        .eq('date', today)
        .single()

      if (!todaysAttendance?.check_in) {
        return NextResponse.json(
          { error: 'Cannot clock out without clocking in first' },
          { status: 400 }
        )
      }

      if (todaysAttendance.check_out) {
        return NextResponse.json(
          { error: 'Already clocked out for today' },
          { status: 400 }
        )
      }

      const { data, error } = await supabase
        .from('attendance')
        .update({
          check_out: now,
          notes: notes ? `${todaysAttendance.notes || ''}${todaysAttendance.notes ? '; ' : ''}${notes}` : todaysAttendance.notes
        })
        .eq('id', todaysAttendance.id)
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
        message: 'Clocked out successfully' 
      })
    }
  } catch (error) {
    console.error('Error handling today\'s attendance action:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}