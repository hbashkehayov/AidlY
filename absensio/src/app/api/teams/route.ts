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
    
    const includeMembers = searchParams.get('include_members') === 'true'
    const includeStats = searchParams.get('include_stats') === 'true'

    const { data: teams, error } = await supabase
      .from('teams')
      .select('*')
      .order('name')

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Enrich teams with team leader and member data
    const enrichedTeams = await Promise.all(
      (teams || []).map(async (team: any) => {
        // Get team leader info
        let teamLeader = null
        if (team.team_leader_id) {
          const { data: leaderData } = await supabase
            .from('profiles')
            .select('id, full_name, email')
            .eq('id', team.team_leader_id)
            .single()
          teamLeader = leaderData
        }

        // Get team members if requested
        let members = null
        if (includeMembers) {
          const { data: memberData } = await supabase
            .from('profiles')
            .select('id, full_name, email, role')
            .eq('team_id', team.id)
            .order('full_name')
          members = memberData || []
        }

        return {
          ...team,
          team_leader: teamLeader,
          ...(includeMembers ? { members } : {})
        }
      })
    )

    // Add team statistics if requested
    if (includeStats && enrichedTeams) {
      const teamsWithStats = await Promise.all(
        enrichedTeams.map(async (team: any) => {
          // Get member count
          const { count: memberCount } = await supabase
            .from('profiles')
            .select('*', { count: 'exact', head: true })
            .eq('team_id', team.id as any)

          // Get current leave requests
          const { count: currentLeaveCount } = await supabase
            .from('leave_requests')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'approved')
            .lte('start_date', new Date().toISOString().split('T')[0])
            .gte('end_date', new Date().toISOString().split('T')[0])
            .in('user_id', 
              team.members?.map((m: any) => m.id as any) || []
            )

          return {
            ...team,
            stats: {
              member_count: memberCount || 0,
              current_on_leave: currentLeaveCount || 0,
              leave_capacity_used: Math.round(((currentLeaveCount || 0) / team.max_on_leave as any) * 100)
            }
          }
        })
      )
      
      return NextResponse.json({ data: teamsWithStats })
    }

    return NextResponse.json({ data: enrichedTeams })
  } catch (error) {
    console.error('Error fetching teams:', error)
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

    // Check if user is admin
    const supabase = await createClient()
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id as any)
      .single()

    if (userProfile?.role as any !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can create teams' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { name, description, team_leader_id, max_on_leave } = body

    // Validate required fields
    if (!name || name.trim() === '') {
      return NextResponse.json(
        { error: 'Team name is required' },
        { status: 400 }
      )
    }

    // Validate team leader exists and has appropriate role
    if (team_leader_id) {
      const { data: teamLeader, error: leaderError } = await supabase
        .from('profiles')
        .select('id, role')
        .eq('id', team_leader_id)
        .single()

      if (leaderError || !teamLeader) {
        return NextResponse.json(
          { error: 'Invalid team leader ID' },
          { status: 400 }
        )
      }

      if (teamLeader.role as any !== 'team_leader' && teamLeader.role as any !== 'admin') {
        return NextResponse.json(
          { error: 'Team leader must have team_leader or admin role' },
          { status: 400 }
        )
      }
    }

    // Validate max_on_leave
    if (max_on_leave !== undefined && (max_on_leave < 1 || max_on_leave > 50)) {
      return NextResponse.json(
        { error: 'Max on leave must be between 1 and 50' },
        { status: 400 }
      )
    }

    // Create team
    const { data: teamData, error } = await supabase
      .from('teams')
      .insert({
        name: name.trim(),
        description: description?.trim() || null,
        team_leader_id: team_leader_id || null,
        max_on_leave: max_on_leave || 2
      })
      .select()
      .single()

    if (error) {
      if (error.code === '23505') { // Unique constraint violation
        return NextResponse.json(
          { error: 'Team name already exists' },
          { status: 409 }
        )
      }
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Fetch team leader info separately if needed
    let teamLeaderInfo = null
    if (teamData.team_leader_id) {
      const { data: leaderData } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('id', teamData.team_leader_id)
        .single()
      teamLeaderInfo = leaderData
    }

    const data = {
      ...teamData,
      team_leader: teamLeaderInfo
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('Error creating team:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}