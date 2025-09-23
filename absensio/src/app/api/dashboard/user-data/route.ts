import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET() {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Single query to get user profile with team info
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select(`
        id,
        email,
        full_name,
        role,
        team_id,
        annual_leave_days,
        used_leave_days,
        teams!profiles_team_id_fkey (
          id,
          name,
          team_leader_id,
          max_on_leave
        )
      `)
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    // Prepare concurrent queries based on user role
    const queries = []

    // 1. User's recent leave requests
    queries.push(
      supabase
        .from('leave_requests')
        .select('id, start_date, end_date, type, status, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(5)
    )

    // 2. Team-specific data for team leaders
    if (profile.role === 'team_leader' && profile.team_id) {
      // First get team member IDs
      const { data: teamMembers } = await supabase
        .from('profiles')
        .select('id')
        .eq('team_id', profile.team_id)
        .neq('id', user.id)

      const teamMemberIds = teamMembers?.map((member: any) => member.id) || []

      if (teamMemberIds.length > 0) {
        // Pending team requests
        queries.push(
          supabase
            .from('leave_requests')
            .select(`
              id,
              user_id,
              start_date,
              end_date,
              type,
              status,
              note,
              created_at,
              profiles!leave_requests_user_id_fkey (
                full_name,
                email
              )
            `)
            .eq('status', 'pending')
            .in('user_id', teamMemberIds)
            .order('created_at', { ascending: false })
            .limit(10)
        )

        // Recent team sick notes
        queries.push(
          supabase
            .from('sick_notes')
            .select(`
              id,
              user_id,
              file_url,
              start_date,
              end_date,
              created_at,
              profiles!sick_notes_user_id_fkey (
                full_name,
                email
              )
            `)
            .in('user_id', teamMemberIds)
            .order('created_at', { ascending: false })
            .limit(10)
        )
      } else {
        // No team members, add empty placeholders that match supabase query structure
        queries.push(Promise.resolve({ data: [], status: 200, statusText: 'OK' }))
        queries.push(Promise.resolve({ data: [], status: 200, statusText: 'OK' }))
      }
    } else {
      // Not a team leader, add empty placeholders that match supabase query structure  
      queries.push(Promise.resolve({ data: [], status: 200, statusText: 'OK' }))
      queries.push(Promise.resolve({ data: [], status: 200, statusText: 'OK' }))
    }

    // Execute all queries concurrently
    const results = await Promise.allSettled(queries)

    // Parse results
    const [userRequestsResult, teamRequestsResult, teamSickNotesResult] = results
    
    const userData = {
      profile: {
        ...profile,
        availableDays: (profile.annual_leave_days || 0) - (profile.used_leave_days || 0)
      },
      recentRequests: userRequestsResult.status === 'fulfilled' ? userRequestsResult.value.data || [] : [],
      teamPendingRequests: teamRequestsResult?.status === 'fulfilled' ? teamRequestsResult.value.data || [] : [],
      teamSickNotes: teamSickNotesResult?.status === 'fulfilled' ? teamSickNotesResult.value.data || [] : [],
    }

    // Add response caching
    const response = NextResponse.json(userData)
    response.headers.set('Cache-Control', 'private, max-age=30, stale-while-revalidate=60')
    
    return response

  } catch (error) {
    console.error('Dashboard API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export const dynamic = 'force-dynamic'