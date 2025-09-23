import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string; userId: string } }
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
        { error: 'Only admins can move team members' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { target_team_id } = body

    if (!target_team_id) {
      return NextResponse.json(
        { error: 'target_team_id is required' },
        { status: 400 }
      )
    }

    // Verify source team exists and user is in it
    const { data: sourceTeam, error: sourceTeamError } = await supabase
      .from('teams')
      .select('id, name')
      .eq('id', params.id as any)
      .single()

    if (sourceTeamError || !sourceTeam) {
      return NextResponse.json({ error: 'Source team not found' }, { status: 404 })
    }

    // Verify target team exists
    const { data: targetTeam, error: targetTeamError } = await supabase
      .from('teams')
      .select('id, name')
      .eq('id', target_team_id)
      .single()

    if (targetTeamError || !targetTeam) {
      return NextResponse.json({ error: 'Target team not found' }, { status: 404 })
    }

    // Verify user exists and is in source team
    const { data: memberToMove, error: memberError } = await supabase
      .from('profiles')
      .select('id, full_name, email, team_id')
      .eq('id', params.userId)
      .eq('team_id', params.id as any)
      .single()

    if (memberError || !memberToMove) {
      return NextResponse.json(
        { error: 'User not found in source team' },
        { status: 404 }
      )
    }

    // Check for pending leave requests that might conflict
    const { data: pendingLeaves, error: leaveError } = await supabase
      .from('leave_requests')
      .select('id, start_date, end_date, type')
      .eq('user_id', params.userId)
      .eq('status', 'pending')

    if (leaveError) {
      return NextResponse.json({ error: leaveError.message }, { status: 500 })
    }

    let warnings = []
    if (pendingLeaves && pendingLeaves.length > 0) {
      warnings.push(`User has ${pendingLeaves.length} pending leave requests that will need re-approval by the new team leader`)
    }

    // Move user to target team
    const { data: updatedUser, error: updateError } = await supabase
      .from('profiles')
      .update({ team_id: target_team_id })
      .eq('id', params.userId)
      .select('id, full_name, email, role, team_id')
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({
      message: `Successfully moved ${memberToMove.full_name as any} from ${sourceTeam.name} to ${targetTeam.name}`,
      data: {
        user: updatedUser,
        source_team: sourceTeam,
        target_team: targetTeam,
        warnings: warnings
      }
    })
  } catch (error) {
    console.error('Error moving team member:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}