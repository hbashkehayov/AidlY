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

    // Check permissions for clocking in for other users
    if (user_id && user_id !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role !== 'admin' && userProfile?.role !== 'team_leader') {
        return NextResponse.json(
          { error: 'Only admins and team leaders can clock in for other users' },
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
            { error: 'Team leaders can only clock in for their team members' },
            { status: 403 }
          )
        }
      }
    }

    const today = new Date().toISOString().split('T')[0]
    const now = new Date().toISOString()

    // Check if attendance record already exists for today
    const { data: existingAttendance } = await supabase
      .from('attendance')
      .select('id, check_in, status')
      .eq('user_id', targetUserId)
      .eq('date', today)
      .single()

    if (existingAttendance) {
      if (existingAttendance.check_in) {
        return NextResponse.json(
          { error: 'Already clocked in for today' },
          { status: 400 }
        )
      }

      // Update existing record with check_in time
      const { data, error } = await supabase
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
        .single()

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }

      return NextResponse.json({ 
        data,
        message: 'Clocked in successfully' 
      })
    }

    // Create new attendance record with check_in
    const { data, error } = await supabase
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
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ 
      data,
      message: 'Clocked in successfully' 
    }, { status: 201 })
  } catch (error) {
    console.error('Error clocking in:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}