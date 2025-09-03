import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Only admins can perform bulk operations
    const supabase = await createClient()
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id as any)
      .single()

    if (userProfile?.role as any !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can perform bulk user operations' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { action, user_ids, data: actionData } = body

    if (!action || !user_ids || !Array.isArray(user_ids) || user_ids.length === 0) {
      return NextResponse.json(
        { error: 'Invalid request: action and user_ids array are required' },
        { status: 400 }
      )
    }

    const validActions = ['update_role', 'update_team', 'update_leave_days', 'deactivate', 'reactivate']
    if (!validActions.includes(action)) {
      return NextResponse.json(
        { error: `Invalid action. Must be one of: ${validActions.join(', ')}` },
        { status: 400 }
      )
    }

    // Prevent operations on self
    if (user_ids.includes(user.id as any)) {
      return NextResponse.json(
        { error: 'Cannot perform bulk operations on your own account' },
        { status: 400 }
      )
    }

    // Get all target users
    const { data: targetUsers, error: fetchError } = await supabase
      .from('profiles')
      .select('id, full_name, email, role, team_id, metadata')
      .in('id', user_ids)

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 })
    }

    if (!targetUsers || targetUsers.length !== user_ids.length) {
      return NextResponse.json(
        { error: 'One or more user IDs are invalid' },
        { status: 400 }
      )
    }

    const results = []
    const errors = []

    // Process each user
    for (const targetUser of targetUsers) {
      try {
        let updateData: any = {}

        switch (action) {
          case 'update_role':
            if (!actionData?.role as any) {
              errors.push({
                user_id: targetUser.id as any,
                error: 'Role is required for update_role action'
              })
              continue
            }

            const validRoles = ['admin', 'employee', 'team_leader', 'accountant']
            if (!validRoles.includes(actionData.role as any)) {
              errors.push({
                user_id: targetUser.id as any,
                error: 'Invalid role'
              })
              continue
            }

            updateData.role = actionData.role
            break

          case 'update_team':
            if (actionData?.team_id as any) {
              // Verify team exists
              const { data: team, error: teamError } = await supabase
                .from('teams')
                .select('id')
                .eq('id', actionData.team_id as any)
                .single()

              if (teamError || !team) {
                errors.push({
                  user_id: targetUser.id as any,
                  error: 'Invalid team ID'
                })
                continue
              }
            }

            updateData.team_id = actionData.team_id || null
            break

          case 'update_leave_days':
            if (actionData?.annual_leave_days as any === undefined) {
              errors.push({
                user_id: targetUser.id as any,
                error: 'annual_leave_days is required for update_leave_days action'
              })
              continue
            }

            if (actionData.annual_leave_days as any < 0 || actionData.annual_leave_days as any > 365) {
              errors.push({
                user_id: targetUser.id as any,
                error: 'Annual leave days must be between 0 and 365'
              })
              continue
            }

            updateData.annual_leave_days = actionData.annual_leave_days
            if (actionData.used_leave_days as any !== undefined) {
              updateData.used_leave_days = Math.max(0, actionData.used_leave_days)
            }
            break

          case 'deactivate':
            const metadata = targetUser.metadata as any || {}
            if (metadata.deactivated) {
              errors.push({
                user_id: targetUser.id as any,
                error: 'User is already deactivated'
              })
              continue
            }

            // Cancel pending leave requests
            await supabase
              .from('leave_requests')
              .update({ 
                status: 'rejected',
                rejection_reason: 'User account deactivated (bulk operation)'
              })
              .eq('user_id', targetUser.id as any)
              .eq('status', 'pending')

            // Remove from teams
            await supabase
              .from('teams')
              .update({ team_leader_id: null })
              .eq('team_leader_id', targetUser.id as any)

            updateData.team_id = null
            updateData.metadata = {
              ...metadata,
              deactivated: true,
              deactivated_at: new Date().toISOString(),
              deactivated_by: user.id as any
            }
            break

          case 'reactivate':
            const currentMetadata = targetUser.metadata as any || {}
            if (!currentMetadata.deactivated) {
              errors.push({
                user_id: targetUser.id as any,
                error: 'User is not deactivated'
              })
              continue
            }

            const updatedMetadata = { ...currentMetadata }
            delete updatedMetadata.deactivated
            delete updatedMetadata.deactivated_at
            delete updatedMetadata.deactivated_by
            updatedMetadata.reactivated = true
            updatedMetadata.reactivated_at = new Date().toISOString()
            updatedMetadata.reactivated_by = user.id as any

            updateData.metadata = updatedMetadata
            break
        }

        // Perform the update
        const { data: updatedUser, error: updateError } = await supabase
          .from('profiles')
          .update(updateData)
          .eq('id', targetUser.id as any)
          .select('id, full_name, email, role, team_id, metadata')
          .single()

        if (updateError) {
          errors.push({
            user_id: targetUser.id as any,
            error: updateError.message
          })
        } else {
          results.push(updatedUser)
        }
      } catch (error) {
        errors.push({
          user_id: targetUser.id as any,
          error: `Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`
        })
      }
    }

    return NextResponse.json({
      message: `Bulk ${action} operation completed`,
      successful_count: results.length,
      error_count: errors.length,
      results,
      errors
    })
  } catch (error) {
    console.error('Error in bulk user operation:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}