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
    const includeUser = searchParams.get('include_user') === 'true'
    // Always show non-archived sick notes only
    
    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    let query = supabase
      .from('sick_notes')
      .select(`
        id,
        user_id,
        file_url,
        start_date,
        end_date,
        created_at,
        updated_at,
        metadata
        ${includeUser ? ', profiles!sick_notes_user_id_fkey(full_name, email, team_id)' : ''}
      `)
      .order('created_at', { ascending: false })

    // Get all notes first, then filter in JavaScript for reliability
    // The Supabase JSON filtering might be causing issues

    // Apply role-based filtering
    if (userProfile?.role === 'employee') {
      // Employees can only see their own sick notes
      query = query.eq('user_id', user.id as any)
    } else if (userProfile?.role === 'team_leader') {
      // Team leaders can see their team's sick notes
      if (userProfile.team_id) {
        const { data: teamMembers } = await supabase
          .from('profiles')
          .select('id')
          .eq('team_id', userProfile.team_id)
        
        const memberIds = teamMembers?.map((m: any) => m.id) || []
        if (memberIds.length > 0) {
          query = query.in('user_id', memberIds)
        } else {
          query = query.eq('user_id', user.id) // No team members, show only own
        }
      } else {
        query = query.eq('user_id', user.id) // No team, show only own
      }
    }
    // Admins and accountants can see all sick notes (no additional filtering)

    // Apply filters
    if (userId) {
      // Additional check: can the user access this specific user's data?
      if (userProfile?.role === 'employee' && userId !== user.id) {
        return NextResponse.json(
          { error: 'Insufficient permissions to view other users\' sick notes' },
          { status: 403 }
        )
      }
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
      console.log('Query error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Filter out archived sick notes
    let filteredData = data || []
    filteredData = filteredData.filter((note: any) => note.metadata?.archived !== 'true')
    console.log('Filtered sick notes (non-archived only):', filteredData.length, 'notes')

    return NextResponse.json({ data: filteredData })
  } catch (error) {
    console.error('Error fetching sick notes:', error)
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
    const { file_url, start_date, end_date, user_id } = body

    // Validate required fields
    if (!file_url || !start_date || !end_date) {
      return NextResponse.json(
        { error: 'Missing required fields: file_url, start_date, end_date' },
        { status: 400 }
      )
    }

    // Validate date format and logic
    const startDate = new Date(start_date)
    const endDate = new Date(end_date)
    
    if (startDate > endDate) {
      return NextResponse.json(
        { error: 'End date must be after or equal to start date' },
        { status: 400 }
      )
    }

    // Determine target user
    let targetUserId = user_id || user.id

    // Check permissions for creating sick notes for other users
    if (user_id && user_id !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role === 'employee') {
        return NextResponse.json(
          { error: 'Employees can only create their own sick notes' },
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
            { error: 'Team leaders can only create sick notes for their team members' },
            { status: 403 }
          )
        }
      }
      // Admins can create for anyone
    }

    // Validate file URL format (should be a Supabase storage URL)
    if (!file_url.includes('supabase')) {
      return NextResponse.json(
        { error: 'Invalid file URL. File must be uploaded to Supabase storage.' },
        { status: 400 }
      )
    }

    // Check for overlapping sick notes
    const { data: overlapping } = await supabase
      .from('sick_notes')
      .select('id')
      .eq('user_id', targetUserId)
      .lte('start_date', end_date)
      .gte('end_date', start_date)

    if (overlapping && overlapping.length > 0) {
      return NextResponse.json(
        { error: 'Overlapping sick note period found. Please check existing records.' },
        { status: 400 }
      )
    }

    // Create sick note
    const { data, error } = await supabase
      .from('sick_notes')
      .insert({
        user_id: targetUserId,
        file_url,
        start_date,
        end_date
      })
      .select(`
        *,
        profiles!sick_notes_user_id_fkey(full_name, email)
      `)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('Error creating sick note:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}