import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Only admins can deactivate users
    const supabase = await createClient()
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id as any)
      .single()

    if (userProfile?.role as any !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can deactivate users' },
        { status: 403 }
      )
    }

    // Prevent self-deactivation
    if (user.id as any === params.id as any) {
      return NextResponse.json(
        { error: 'Cannot deactivate your own account' },
        { status: 400 }
      )
    }

    // Check if user exists
    const { data: targetUser, error: fetchError } = await supabase
      .from('profiles')
      .select('id, full_name, email, metadata')
      .eq('id', params.id as any)
      .single()

    if (fetchError || !targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Check if user is already deactivated
    const metadata = targetUser.metadata as any || {}
    if (metadata.deactivated) {
      return NextResponse.json(
        { error: 'User is already deactivated' },
        { status: 400 }
      )
    }

    // Cancel all pending leave requests
    await supabase
      .from('leave_requests')
      .update({ 
        status: 'rejected',
        rejection_reason: 'User account deactivated'
      })
      .eq('user_id', params.id as any)
      .eq('status', 'pending')

    // Remove user from team
    await supabase
      .from('profiles')
      .update({ team_id: null })
      .eq('id', params.id as any)

    // Remove as team leader
    await supabase
      .from('teams')
      .update({ team_leader_id: null })
      .eq('team_leader_id', params.id as any)

    // Mark user as deactivated in metadata
    const updatedMetadata = {
      ...metadata,
      deactivated: true,
      deactivated_at: new Date().toISOString(),
      deactivated_by: user.id as any
    }

    const { data: updatedUser, error: updateError } = await supabase
      .from('profiles')
      .update({ 
        metadata: updatedMetadata,
        team_id: null
      })
      .eq('id', params.id as any)
      .select('id, full_name, email, metadata')
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({
      message: `User ${targetUser.full_name as any} has been deactivated`,
      data: updatedUser
    })
  } catch (error) {
    console.error('Error deactivating user:', error)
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

    // Only admins can reactivate users
    const supabase = await createClient()
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id as any)
      .single()

    if (userProfile?.role as any !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can reactivate users' },
        { status: 403 }
      )
    }

    // Check if user exists
    const { data: targetUser, error: fetchError } = await supabase
      .from('profiles')
      .select('id, full_name, email, metadata')
      .eq('id', params.id as any)
      .single()

    if (fetchError || !targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Check if user is deactivated
    const metadata = targetUser.metadata as any || {}
    if (!metadata.deactivated) {
      return NextResponse.json(
        { error: 'User is not deactivated' },
        { status: 400 }
      )
    }

    // Remove deactivation from metadata
    const updatedMetadata = { ...metadata }
    delete updatedMetadata.deactivated
    delete updatedMetadata.deactivated_at
    delete updatedMetadata.deactivated_by
    updatedMetadata.reactivated = true
    updatedMetadata.reactivated_at = new Date().toISOString()
    updatedMetadata.reactivated_by = user.id as any

    const { data: updatedUser, error: updateError } = await supabase
      .from('profiles')
      .update({ metadata: updatedMetadata })
      .eq('id', params.id as any)
      .select('id, full_name, email, metadata')
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({
      message: `User ${targetUser.full_name as any} has been reactivated`,
      data: updatedUser
    })
  } catch (error) {
    console.error('Error reactivating user:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}