import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Verify team exists
    const { data: team, error: teamError } = await supabase
      .from('teams')
      .select('id, name')
      .eq('id', params.id as any)
      .single()

    if (teamError || !team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 })
    }

    // Get team members
    const { data: members, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, role, annual_leave_days, used_leave_days, created_at')
      .eq('team_id', params.id as any)
      .order('full_name')

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Calculate leave balance for each member
    const membersWithBalance = members?.map((member: any) => ({
      ...member,
      available_leave_days: member.annual_leave_days as any - member.used_leave_days as any,
      leave_balance_percentage: Math.round(((member.annual_leave_days as any - member.used_leave_days as any) / member.annual_leave_days as any) * 100)
    })) || []

    return NextResponse.json({ 
      data: {
        team: team,
        members: membersWithBalance,
        member_count: membersWithBalance.length
      }
    })
  } catch (error) {
    console.error('Error fetching team members:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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
        { error: 'Only admins can add team members' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { user_ids } = body

    if (!user_ids || !Array.isArray(user_ids) || user_ids.length === 0) {
      return NextResponse.json(
        { error: 'user_ids array is required' },
        { status: 400 }
      )
    }

    // Verify team exists
    const { data: team, error: teamError } = await supabase
      .from('teams')
      .select('id, name')
      .eq('id', params.id as any)
      .single()

    if (teamError || !team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 })
    }

    // Verify all users exist
    const { data: users, error: usersError } = await supabase
      .from('profiles')
      .select('id, full_name, email, team_id')
      .in('id', user_ids)

    if (usersError) {
      return NextResponse.json({ error: usersError.message }, { status: 500 })
    }

    if (!users || users.length !== user_ids.length) {
      return NextResponse.json(
        { error: 'One or more user IDs are invalid' },
        { status: 400 }
      )
    }

    // Check if any users are already in other teams
    const usersInTeams = users.filter((u: any) => u.team_id as any && u.team_id as any !== params.id as any)
    if (usersInTeams.length > 0) {
      return NextResponse.json(
        { 
          error: 'Some users are already in other teams',
          users_in_teams: usersInTeams.map((u: any) => ({ id: u.id as any, name: u.full_name as any, current_team_id: u.team_id as any }))
        },
        { status: 400 }
      )
    }

    // Update users to add them to the team
    const { data: updatedUsers, error: updateError } = await supabase
      .from('profiles')
      .update({ team_id: params.id as any })
      .in('id', user_ids)
      .select('id, full_name, email, role, team_id')

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({
      message: `Successfully added ${updatedUsers?.length || 0} members to team`,
      data: {
        team: team,
        added_members: updatedUsers
      }
    })
  } catch (error) {
    console.error('Error adding team members:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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
        { error: 'Only admins can remove team members' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { user_ids } = body

    if (!user_ids || !Array.isArray(user_ids) || user_ids.length === 0) {
      return NextResponse.json(
        { error: 'user_ids array is required' },
        { status: 400 }
      )
    }

    // Verify users exist and are in this team
    const { data: users, error: usersError } = await supabase
      .from('profiles')
      .select('id, full_name, email, team_id')
      .in('id', user_ids)
      .eq('team_id', params.id as any)

    if (usersError) {
      return NextResponse.json({ error: usersError.message }, { status: 500 })
    }

    if (!users || users.length === 0) {
      return NextResponse.json(
        { error: 'No users found in this team with the provided IDs' },
        { status: 404 }
      )
    }

    // Remove users from team
    const { data: updatedUsers, error: updateError } = await supabase
      .from('profiles')
      .update({ team_id: null })
      .in('id', user_ids)
      .eq('team_id', params.id as any)
      .select('id, full_name, email')

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({
      message: `Successfully removed ${updatedUsers?.length || 0} members from team`,
      data: {
        removed_members: updatedUsers
      }
    })
  } catch (error) {
    console.error('Error removing team members:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}