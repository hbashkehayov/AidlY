import { NextRequest, NextResponse } from 'next/server'
import { createClient, createAdminClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  console.log('=== USER CREATION API CALLED ===')
  try {
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    console.log('Auth check:', { hasUser: !!user, authError })
    if (authError || !user) {
      console.log('Authentication failed')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user is admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    console.log('Profile check:', { profile })
    if (!profile || profile.role !== 'admin') {
      console.log('Not admin - returning 403')
      return NextResponse.json({ error: 'Forbidden - Admin access required' }, { status: 403 })
    }

    const body = await request.json()
    const { full_name, email, password, role, team_id, annual_leave_days } = body

    // Debug logging for received data
    console.log('Received body:', {
      full_name,
      email,
      password: password ? '[REDACTED]' : 'MISSING',
      role,
      team_id,
      annual_leave_days,
      rawBody: body
    })

    // Validate required fields
    if (!full_name || !email || !password) {
      return NextResponse.json({
        error: 'Missing required fields: full_name, email, password'
      }, { status: 400 })
    }

    // Validate role
    const validRoles = ['employee', 'team_lead', 'team_leader', 'accountant', 'admin']
    if (role && !validRoles.includes(role)) {
      return NextResponse.json({
        error: `Invalid role. Must be one of: ${validRoles.join(', ')}`
      }, { status: 400 })
    }

    // Create auth user using Supabase admin client
    const adminClient = createAdminClient()

    // Debug logging
    console.log('Service role key exists:', !!process.env.SUPABASE_SERVICE_ROLE_KEY)
    console.log('Service role key starts with:', process.env.SUPABASE_SERVICE_ROLE_KEY?.substring(0, 20) + '...')

    const { data: authData, error: authUserError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name
      }
    })

    console.log('Auth user creation result:', { authData: !!authData, error: authUserError })

    if (authUserError) {
      return NextResponse.json({
        error: `Failed to create auth user: ${authUserError.message}`
      }, { status: 400 })
    }

    if (!authData.user) {
      return NextResponse.json({
        error: 'Failed to create user - no user data returned'
      }, { status: 500 })
    }

    // Create or update profile record using admin client to bypass RLS
    // Using upsert because Supabase might auto-create a profile with default values
    const profileUpsertData = {
      id: authData.user.id,
      email: authData.user.email,
      full_name,
      role: role || 'employee',
      team_id: team_id || null,
      annual_leave_days: annual_leave_days || 25,
      used_leave_days: 0,
    }

    console.log('Profile upsert data:', profileUpsertData)

    const { data: profileData, error: profileError } = await adminClient
      .from('profiles')
      .upsert(profileUpsertData, {
        onConflict: 'id',
        ignoreDuplicates: false
      })
      .select()
      .single()

    console.log('Profile upsert result:', { profileData, error: profileError })

    if (profileError) {
      // If profile upsert fails, try to delete the auth user
      await adminClient.auth.admin.deleteUser(authData.user.id)
      return NextResponse.json({
        error: `Failed to create/update profile: ${profileError.message}`
      }, { status: 500 })
    }

    return NextResponse.json({
      message: 'User created successfully',
      user: {
        id: profileData.id,
        email: profileData.email,
        full_name: profileData.full_name,
        role: profileData.role,
        team_id: profileData.team_id,
        annual_leave_days: profileData.annual_leave_days,
        used_leave_days: profileData.used_leave_days,
        created_at: profileData.created_at
      }
    }, { status: 201 })

  } catch (error) {
    console.error('Create user error:', error)
    return NextResponse.json({
      error: 'Internal server error'
    }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user has permission to view users (admin or accountant)
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['admin', 'accountant'].includes(profile.role)) {
      return NextResponse.json({ error: 'Forbidden - Admin or Accountant access required' }, { status: 403 })
    }

    // Get all users with their team information
    const { data: users, error: usersError } = await supabase
      .from('profiles')
      .select(`
        id,
        email,
        full_name,
        role,
        team_id,
        annual_leave_days,
        used_leave_days,
        avatar_url,
        created_at,
        updated_at,
        teams:team_id(
          id,
          name,
          description
        )
      `)
      .order('created_at', { ascending: false })

    if (usersError) {
      return NextResponse.json({
        error: `Failed to fetch users: ${usersError.message}`
      }, { status: 500 })
    }

    return NextResponse.json({
      users: users || []
    }, { status: 200 })

  } catch (error) {
    console.error('Get users error:', error)
    return NextResponse.json({
      error: 'Internal server error'
    }, { status: 500 })
  }
}