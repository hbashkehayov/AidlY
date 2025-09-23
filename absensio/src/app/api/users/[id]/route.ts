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

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id as any)
      .single()

    if (!userProfile) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 })
    }

    // Users can view their own profile, team leaders can view their team members,
    // admins and accountants can view any profile
    const canView = 
      user.id as any === params.id as any || // Own profile
      userProfile.role as any === 'admin' || 
      userProfile.role as any === 'accountant' ||
      (userProfile.role as any === 'team_leader') // Team leaders can view anyone (we'll filter by team if needed)

    if (!canView) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    const { data: targetUser, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, role, team_id, annual_leave_days, used_leave_days, created_at, updated_at')
      .eq('id', params.id as any)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Additional check for team leaders - they can only view their team members
    if (userProfile.role as any === 'team_leader' && user.id as any !== params.id as any) {
      if (targetUser.team_id as any !== userProfile.team_id as any) {
        return NextResponse.json(
          { error: 'Can only view members of your own team' },
          { status: 403 }
        )
      }
    }

    // Add team information
    let team = null
    if (targetUser.team_id) {
      const { data: teamData } = await supabase
        .from('teams')
        .select('id, name, description, team_leader_id')
        .eq('id', targetUser.team_id as any)
        .single()
      
      team = teamData
    }

    // Add leave statistics
    const { count: totalRequests } = await supabase
      .from('leave_requests')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', params.id as any)

    const { count: pendingRequests } = await supabase
      .from('leave_requests')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', params.id as any)
      .eq('status', 'pending')

    const { count: approvedRequests } = await supabase
      .from('leave_requests')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', params.id as any)
      .eq('status', 'approved')

    const userWithStats = {
      ...targetUser,
      team,
      stats: {
        available_leave_days: targetUser.annual_leave_days as any - targetUser.used_leave_days as any,
        leave_balance_percentage: Math.round(((targetUser.annual_leave_days as any - targetUser.used_leave_days as any) / targetUser.annual_leave_days as any) * 100),
        total_requests: totalRequests || 0,
        pending_requests: pendingRequests || 0,
        approved_requests: approvedRequests || 0
      }
    }

    return NextResponse.json({ data: userWithStats })
  } catch (error) {
    console.error('Error fetching user:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const body = await request.json()
    const { full_name, role, team_id, annual_leave_days, used_leave_days } = body

    // Get current user permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id as any)
      .single()

    if (!userProfile) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 })
    }

    // Get target user
    const { data: targetUser, error: fetchError } = await supabase
      .from('profiles')
      .select('id, role, team_id, full_name, email')
      .eq('id', params.id as any)
      .single()

    if (fetchError || !targetUser) {
      return NextResponse.json({ error: 'Target user not found' }, { status: 404 })
    }

    // Permission checks
    const isOwnProfile = user.id as any === params.id as any
    const isAdmin = userProfile.role as any === 'admin'
    const isTeamLeader = userProfile.role as any === 'team_leader' && userProfile.team_id as any === targetUser.team_id as any

    if (!isOwnProfile && !isAdmin && !isTeamLeader) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    // Build update object based on permissions
    const updateData: any = {}

    // Anyone can update their own name
    if (full_name !== undefined && (isOwnProfile || isAdmin)) {
      if (full_name.trim() === '') {
        return NextResponse.json(
          { error: 'Full name cannot be empty' },
          { status: 400 }
        )
      }
      updateData.full_name = full_name.trim()
    }

    // Only admins can change roles
    if (role !== undefined) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: 'Only admins can change user roles' },
          { status: 403 }
        )
      }
      
      const validRoles = ['admin', 'employee', 'team_leader', 'accountant']
      if (!validRoles.includes(role)) {
        return NextResponse.json(
          { error: 'Invalid role' },
          { status: 400 }
        )
      }
      updateData.role = role
    }

    // Only admins can change team assignments
    if (team_id !== undefined) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: 'Only admins can change team assignments' },
          { status: 403 }
        )
      }

      if (team_id) {
        const { data: team, error: teamError } = await supabase
          .from('teams')
          .select('id')
          .eq('id', team_id)
          .single()

        if (teamError || !team) {
          return NextResponse.json(
            { error: 'Invalid team ID' },
            { status: 400 }
          )
        }
      }
      updateData.team_id = team_id
    }

    // Only admins can change annual leave days
    if (annual_leave_days !== undefined) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: 'Only admins can change annual leave days' },
          { status: 403 }
        )
      }

      if (annual_leave_days < 0 || annual_leave_days > 365) {
        return NextResponse.json(
          { error: 'Annual leave days must be between 0 and 365' },
          { status: 400 }
        )
      }
      updateData.annual_leave_days = annual_leave_days
    }

    // Only admins can directly change used leave days (normally calculated from approved requests)
    if (used_leave_days !== undefined) {
      if (!isAdmin) {
        return NextResponse.json(
          { error: 'Only admins can directly change used leave days' },
          { status: 403 }
        )
      }

      if (used_leave_days < 0) {
        return NextResponse.json(
          { error: 'Used leave days cannot be negative' },
          { status: 400 }
        )
      }
      updateData.used_leave_days = used_leave_days
    }

    // If no valid updates, return error
    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields to update or insufficient permissions' },
        { status: 400 }
      )
    }

    // Perform update
    const { data: updatedUser, error: updateError } = await supabase
      .from('profiles')
      .update(updateData)
      .eq('id', params.id as any)
      .select('id, full_name, email, role, team_id, annual_leave_days, used_leave_days, created_at, updated_at')
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    // Add team information to updated user
    let updatedTeam = null
    if (updatedUser.team_id) {
      const { data: teamData } = await supabase
        .from('teams')
        .select('id, name, description, team_leader_id')
        .eq('id', updatedUser.team_id as any)
        .single()
      
      updatedTeam = teamData
    }

    return NextResponse.json({ 
      data: {
        ...updatedUser,
        team: updatedTeam
      },
      message: 'User updated successfully'
    })
  } catch (error) {
    console.error('Error updating user:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Only admins can delete users
    const supabase = await createClient()
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id as any)
      .single()

    if (userProfile?.role as any !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can delete users' },
        { status: 403 }
      )
    }

    // Prevent self-deletion
    if (user.id as any === params.id as any) {
      return NextResponse.json(
        { error: 'Cannot delete your own account' },
        { status: 400 }
      )
    }

    // Check if user exists
    const { data: targetUser, error: fetchError } = await supabase
      .from('profiles')
      .select('id, full_name, email, role')
      .eq('id', params.id as any)
      .single()

    if (fetchError || !targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Check for dependent records that would prevent deletion
    const { count: leaveRequestCount } = await supabase
      .from('leave_requests')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', params.id as any)

    const { count: sickNotesCount } = await supabase
      .from('sick_notes')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', params.id as any)

    const { count: attendanceCount } = await supabase
      .from('attendance')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', params.id as any)

    const { count: teamsAsLeaderCount } = await supabase
      .from('teams')
      .select('*', { count: 'exact', head: true })
      .eq('team_leader_id', params.id as any)

    if ((leaveRequestCount || 0) > 0 || (sickNotesCount || 0) > 0 || 
        (attendanceCount || 0) > 0 || (teamsAsLeaderCount || 0) > 0) {
      return NextResponse.json({
        error: 'Cannot delete user with existing records',
        details: {
          leave_requests: leaveRequestCount || 0,
          sick_notes: sickNotesCount || 0,
          attendance_records: attendanceCount || 0,
          teams_as_leader: teamsAsLeaderCount || 0
        },
        suggestion: 'Consider deactivating the user instead of deleting, or reassign their records first'
      }, { status: 400 })
    }

    // Delete the user profile (this will cascade through auth.users via FK)
    const { error: deleteError } = await supabase
      .from('profiles')
      .delete()
      .eq('id', params.id as any)

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 })
    }

    return NextResponse.json({ 
      message: `User ${targetUser.full_name as any} (${targetUser.email as any}) deleted successfully` 
    })
  } catch (error) {
    console.error('Error deleting user:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}