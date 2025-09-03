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
    
    const status = searchParams.get('status')
    const userId = searchParams.get('user_id')
    const startDate = searchParams.get('start_date')
    const endDate = searchParams.get('end_date')
    
    let query = supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email, team_id),
        approver:profiles!leave_requests_approver_id_fkey(full_name, email)
      `)
      .order('created_at', { ascending: false })

    // Apply filters
    if (status) {
      query = query.eq('status', status)
    }
    
    if (userId) {
      query = query.eq('user_id', userId)
    }
    
    if (startDate) {
      query = query.gte('start_date', startDate)
    }
    
    if (endDate) {
      query = query.lte('end_date', endDate)
    }

    const { data, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ data })
  } catch (error) {
    console.error('Error fetching leave requests:', error)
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

    const body = await request.json()
    const { type, start_date, end_date, note } = body

    // Validate required fields
    if (!type || !start_date || !end_date) {
      return NextResponse.json(
        { error: 'Missing required fields: type, start_date, end_date' },
        { status: 400 }
      )
    }

    // Validate date format and logic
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

    const supabase = await createClient()

    // Check if user has enough leave days (for paid leave)
    if (type === 'paid') {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('annual_leave_days, used_leave_days')
        .eq('id', user.id as any)
        .single()

      if (profileError || !profile) {
        return NextResponse.json({ error: profileError?.message || 'Profile not found' }, { status: 500 })
      }

      const requestedDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))
      const availableDays = (profile as any).annual_leave_days as any - (profile as any).used_leave_days as any

      if (requestedDays > availableDays) {
        return NextResponse.json(
          { 
            error: `Insufficient leave days. Requested: ${requestedDays}, Available: ${availableDays}` 
          },
          { status: 400 }
        )
      }
    }

    // Check team leave limits
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('team_id')
      .eq('id', user.id as any)
      .single()

    if (userProfile && (userProfile as any).team_id as any) {
      const { data: teamLeaveCount } = await (supabase as any)
        .rpc('check_team_leave_limit', {
          p_team_id: (userProfile as any).team_id as any,
          p_start_date: start_date,
          p_end_date: end_date,
          p_exclude_user_id: user.id as any
        })

      const { data: team } = await supabase
        .from('teams')
        .select('max_on_leave')
        .eq('id', (userProfile as any).team_id as any)
        .single()

      if (team && teamLeaveCount !== null && teamLeaveCount >= (team as any).max_on_leave as any) {
        return NextResponse.json(
          { 
            error: `Team leave limit exceeded. Maximum ${(team as any).max_on_leave as any} people can be on leave during this period.` 
          },
          { status: 400 }
        )
      }
    }

    // Create leave request
    const { data, error } = await supabase
      .from('leave_requests')
      .insert({
        user_id: user.id as any,
        type,
        start_date,
        end_date,
        note,
        status: 'pending'
      } as any)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('Error creating leave request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}