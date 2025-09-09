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
    
    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id as any)
      .single()

    if (!userProfile || !['admin', 'team_leader', 'accountant'].includes(userProfile.role as any)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    // Parse query parameters
    const role = searchParams.get('role')
    const teamId = searchParams.get('team_id')
    const includeTeam = searchParams.get('include_team') === 'true'
    const includeStats = searchParams.get('include_stats') === 'true'
    const search = searchParams.get('search')

    let query = supabase
      .from('profiles')
      .select('id, full_name, email, role, team_id, annual_leave_days, used_leave_days, created_at, updated_at')
      .order('full_name')

    // Apply role-based filtering for non-admins
    if (userProfile.role as any === 'team_leader') {
      // Team leaders can only see their team members
      const { data: leaderProfile } = await supabase
        .from('profiles')
        .select('team_id')
        .eq('id', user.id as any)
        .single()

      if (leaderProfile?.team_id as any) {
        query = query.eq('team_id', leaderProfile.team_id as any)
      } else {
        // If team leader has no team, they can only see themselves
        query = query.eq('id', user.id as any)
      }
    }

    // Apply filters
    if (role) {
      query = query.eq('role', role)
    }

    if (teamId) {
      query = query.eq('team_id', teamId)
    }

    if (search) {
      query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`)
    }

    const { data: users, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Add team information if requested
    let usersWithTeams = users
    if (includeTeam && users) {
      // Get all teams
      const { data: teams } = await supabase
        .from('teams')
        .select('id, name, description, team_leader_id')

      usersWithTeams = users.map((user: any) => ({
        ...user,
        team: user.team_id ? teams?.find((team: any) => team.id === user.team_id) : null
      }))
    }

    // Add user statistics if requested
    if (includeStats && usersWithTeams) {
      const usersWithStats = await Promise.all(
        usersWithTeams.map(async (userRecord: any) => {
          // Get leave requests count
          const { count: totalRequests } = await supabase
            .from('leave_requests')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userRecord.id as any)

          const { count: pendingRequests } = await supabase
            .from('leave_requests')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userRecord.id as any)
            .eq('status', 'pending')

          const { count: approvedRequests } = await supabase
            .from('leave_requests')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userRecord.id as any)
            .eq('status', 'approved')

          return {
            ...userRecord,
            stats: {
              available_leave_days: userRecord.annual_leave_days as any - userRecord.used_leave_days as any,
              leave_balance_percentage: Math.round(((userRecord.annual_leave_days as any - userRecord.used_leave_days as any) / userRecord.annual_leave_days as any) * 100),
              total_requests: totalRequests || 0,
              pending_requests: pendingRequests || 0,
              approved_requests: approvedRequests || 0
            }
          }
        })
      )
      
      return NextResponse.json({ data: usersWithStats })
    }

    return NextResponse.json({ data: usersWithTeams })
  } catch (error) {
    console.error('Error fetching users:', error)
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

    // Check if user is admin (only admins can create users directly)
    const supabase = await createClient()
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id as any)
      .single()

    if (userProfile?.role as any !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can create users directly' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { email, full_name, role = 'employee', team_id, annual_leave_days = 20 } = body

    // Validate required fields
    if (!email || !full_name) {
      return NextResponse.json(
        { error: 'Email and full name are required' },
        { status: 400 }
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      )
    }

    // Validate role
    const validRoles = ['admin', 'employee', 'team_leader', 'accountant']
    if (!validRoles.includes(role)) {
      return NextResponse.json(
        { error: 'Invalid role' },
        { status: 400 }
      )
    }

    // Validate team if provided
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

    // Validate annual leave days
    if (annual_leave_days < 0 || annual_leave_days > 365) {
      return NextResponse.json(
        { error: 'Annual leave days must be between 0 and 365' },
        { status: 400 }
      )
    }

    // Check if user already exists
    const { data: existingUser } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single()

    if (existingUser) {
      return NextResponse.json(
        { error: 'User with this email already exists' },
        { status: 409 }
      )
    }

    // For manual user creation, we'll create a profile entry that can be linked later
    // when the user actually signs up. This is a placeholder approach.
    // In a real system, you might want to send an invitation email instead.
    
    return NextResponse.json(
      { 
        error: 'Direct user creation not implemented. Users must sign up through the normal registration process, then admins can update their roles and teams.',
        suggestion: 'Consider implementing an invitation system instead'
      },
      { status: 501 }
    )
  } catch (error) {
    console.error('Error creating user:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}