import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import type { TeamWithLeader, TeamWithMembers, TeamUpdate, UserRole } from '@/types/api'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const includeMembers = searchParams.get('include_members') === 'true'

    const { data: teamData, error } = await supabase
      .from('teams')
      .select('*')
      .eq('id', resolvedParams.id)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    if (!teamData) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 })
    }

    // Get team leader info
    let teamLeader = null
    if (teamData.team_leader_id) {
      const { data: leaderData } = await supabase
        .from('profiles')
        .select('id, full_name, email, role')
        .eq('id', teamData.team_leader_id)
        .single()
      teamLeader = leaderData
    }

    // Get team members if requested
    let members = null
    if (includeMembers) {
      const { data: memberData } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, annual_leave_days, used_leave_days')
        .eq('team_id', teamData.id)
        .order('full_name')
      members = memberData || []
    }

    const data = {
      ...teamData,
      team_leader: teamLeader,
      ...(includeMembers ? { members } : {})
    }

    return NextResponse.json({ data })
  } catch (error) {
    console.error('Error fetching team:', error)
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
  try {
    const resolvedParams = await params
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

    if (userProfile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can update teams' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { name, description, team_leader_id, max_on_leave } = body

    // Validate team exists
    const { data: existingTeam, error: fetchError } = await supabase
      .from('teams')
      .select('id')
      .eq('id', resolvedParams.id)
      .single()

    if (fetchError || !existingTeam) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 })
    }

    // Validate team leader if provided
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

      if (teamLeader.role !== 'team_leader' && teamLeader.role !== 'admin') {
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

    // Build update object
    const updateData: TeamUpdate = {}
    if (name !== undefined) updateData.name = name.trim()
    if (description !== undefined) updateData.description = description?.trim() || null
    if (team_leader_id !== undefined) updateData.team_leader_id = team_leader_id
    if (max_on_leave !== undefined) updateData.max_on_leave = max_on_leave

    // Update team
    const { data: teamData, error } = await supabase
      .from('teams')
      .update(updateData)
      .eq('id', resolvedParams.id)
      .select('*')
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

    // Get team leader info
    let teamLeader = null
    if (teamData.team_leader_id) {
      const { data: leaderData } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('id', teamData.team_leader_id)
        .single()
      teamLeader = leaderData
    }

    const data = {
      ...teamData,
      team_leader: teamLeader
    }

    return NextResponse.json({ data })
  } catch (error) {
    console.error('Error updating team:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params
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

    if (userProfile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can delete teams' },
        { status: 403 }
      )
    }

    // Check if team has members
    const { count: memberCount } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('team_id', resolvedParams.id as any)

    if (memberCount && memberCount > 0) {
      return NextResponse.json(
        { error: 'Cannot delete team with existing members. Move members to other teams first.' },
        { status: 400 }
      )
    }

    // Delete team
    const { error } = await supabase
      .from('teams')
      .delete()
      .eq('id', resolvedParams.id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ message: 'Team deleted successfully' })
  } catch (error) {
    console.error('Error deleting team:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}