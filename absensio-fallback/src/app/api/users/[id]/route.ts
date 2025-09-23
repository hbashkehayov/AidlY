import { NextRequest, NextResponse } from 'next/server'
import { createClient, createAdminClient } from '@/lib/supabase/server'

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  console.log('=== USER DELETION API CALLED ===', id)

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

    // Check if the user to delete exists
    const { data: userToDelete, error: fetchError } = await supabase
      .from('profiles')
      .select('id, full_name, email, role')
      .eq('id', id)
      .single()

    console.log('User to delete:', { userToDelete, fetchError })
    if (fetchError || !userToDelete) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Prevent deletion of the current admin user
    if (userToDelete.id === user.id) {
      return NextResponse.json({ error: 'Cannot delete your own account' }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // First, delete the profile from the database
    // This should cascade delete related records due to ON DELETE CASCADE constraints
    console.log('Deleting profile from database...')
    const { error: profileDeleteError } = await adminClient
      .from('profiles')
      .delete()
      .eq('id', id)

    if (profileDeleteError) {
      console.error('Profile deletion error:', profileDeleteError)
      return NextResponse.json({
        error: `Failed to delete user profile: ${profileDeleteError.message}`
      }, { status: 500 })
    }

    // Then, delete the auth user
    console.log('Deleting auth user...')
    const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(id)

    if (authDeleteError) {
      console.error('Auth user deletion error:', authDeleteError)
      // If auth deletion fails, we should try to restore the profile or at least log the issue
      console.error('Warning: Profile was deleted but auth user deletion failed. Manual cleanup may be required.')
      return NextResponse.json({
        error: `Failed to delete auth user: ${authDeleteError.message}`
      }, { status: 500 })
    }

    console.log('User deletion completed successfully')
    return NextResponse.json({
      message: 'User deleted successfully',
      deletedUser: {
        id: userToDelete.id,
        full_name: userToDelete.full_name,
        email: userToDelete.email
      }
    })

  } catch (error) {
    console.error('Error deleting user:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user has permission to view user details
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['admin', 'accountant'].includes(profile.role)) {
      return NextResponse.json({ error: 'Forbidden - Admin or Accountant access required' }, { status: 403 })
    }

    // Get user details with team information
    const { data: userData, error: userError } = await supabase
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
      .eq('id', id)
      .single()

    if (userError || !userData) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    return NextResponse.json({
      user: userData
    }, { status: 200 })

  } catch (error) {
    console.error('Get user error:', error)
    return NextResponse.json({
      error: 'Internal server error'
    }, { status: 500 })
  }
}