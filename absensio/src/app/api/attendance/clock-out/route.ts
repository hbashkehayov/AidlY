import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const body = await request.json()
    const { user_id, notes } = body

    // Determine target user
    const targetUserId = user_id || user.id

    // Check permissions for clocking out for other users
    if (user_id && user_id !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role !== 'admin' && userProfile?.role !== 'team_leader') {
        return NextResponse.json(
          { error: 'Only admins and team leaders can clock out for other users' },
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
            { error: 'Team leaders can only clock out for their team members' },
            { status: 403 }
          )
        }
      }
    }

    const today = new Date().toISOString().split('T')[0]
    const now = new Date().toISOString()

    // Find today's attendance record
    const { data: todaysAttendance } = await supabase
      .from('attendance')
      .select('id, check_in, check_out, status')
      .eq('user_id', targetUserId)
      .eq('date', today)
      .single()

    if (!todaysAttendance) {
      return NextResponse.json(
        { error: 'No attendance record found for today. Please clock in first.' },
        { status: 404 }
      )
    }

    if (!todaysAttendance.check_in) {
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

    // Validate that check_out is after check_in
    const checkInTime = new Date(todaysAttendance.check_in)
    const checkOutTime = new Date(now)
    
    if (checkOutTime <= checkInTime) {
      return NextResponse.json(
        { error: 'Clock out time must be after clock in time' },
        { status: 400 }
      )
    }

    // Update attendance record with check_out time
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

    // Calculate work duration
    const workDuration = Math.round((checkOutTime.getTime() - checkInTime.getTime()) / (1000 * 60)) // minutes

    return NextResponse.json({ 
      data: {
        ...data,
        work_duration_minutes: workDuration
      },
      message: 'Clocked out successfully'
    })
  } catch (error) {
    console.error('Error clocking out:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}