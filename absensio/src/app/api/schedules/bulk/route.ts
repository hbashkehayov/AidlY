import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const body = await request.json()
    const { user_id, schedules, operation = 'create' } = body

    // Determine target user
    const targetUserId = user_id || user.id

    // Check permissions
    if (user_id && user_id !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role === 'employee') {
        return NextResponse.json(
          { error: 'Employees can only manage their own schedules' },
          { status: 403 }
        )
      }

      if (userProfile?.role === 'team_leader') {
        // Check if target user is in the same team
        const { data: targetProfile } = await supabase
          .from('profiles')
          .select('team_id')
          .eq('id', user_id)
          .single()

        if (targetProfile?.team_id !== userProfile.team_id) {
          return NextResponse.json(
            { error: 'Team leaders can only manage schedules for their team members' },
            { status: 403 }
          )
        }
      }
      // Admins can manage for anyone
    }

    if (!schedules || !Array.isArray(schedules)) {
      return NextResponse.json(
        { error: 'schedules array is required' },
        { status: 400 }
      )
    }

    if (!['create', 'replace', 'update'].includes(operation)) {
      return NextResponse.json(
        { error: 'Invalid operation. Must be "create", "replace", or "update"' },
        { status: 400 }
      )
    }

    // Validate each schedule in the array
    for (const schedule of schedules) {
      const { day_of_week, start_time, end_time } = schedule

      // Validate required fields
      if (day_of_week === undefined || day_of_week === null || !start_time || !end_time) {
        return NextResponse.json(
          { error: 'Each schedule must have day_of_week, start_time, and end_time' },
          { status: 400 }
        )
      }

      // Validate day_of_week
      if (day_of_week < 0 || day_of_week > 6) {
        return NextResponse.json(
          { error: 'day_of_week must be between 0 (Sunday) and 6 (Saturday)' },
          { status: 400 }
        )
      }

      // Validate time format
      const startTime = new Date(`2024-01-01 ${start_time}`)
      const endTime = new Date(`2024-01-01 ${end_time}`)
      
      if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
        return NextResponse.json(
          { error: 'Invalid time format. Use HH:MM format (e.g., "09:00")' },
          { status: 400 }
        )
      }

      if (startTime >= endTime) {
        return NextResponse.json(
          { error: 'End time must be after start time' },
          { status: 400 }
        )
      }
    }

    // Check for duplicate days in the input
    const days = schedules.map((s: any) => s.day_of_week)
    const uniqueDays = [...new Set(days)]
    if (days.length !== uniqueDays.length) {
      return NextResponse.json(
        { error: 'Duplicate days found in schedules array' },
        { status: 400 }
      )
    }

    if (operation === 'replace') {
      // Delete existing schedules for the user
      const { error: deleteError } = await supabase
        .from('schedules')
        .delete()
        .eq('user_id', targetUserId)

      if (deleteError) {
        return NextResponse.json({ error: deleteError.message }, { status: 500 })
      }
    }

    const results = []
    const errors = []

    for (const schedule of schedules) {
      const { day_of_week, start_time, end_time, is_active = true } = schedule

      if (operation === 'create' || operation === 'replace') {
        // Insert new schedule
        const { data, error } = await supabase
          .from('schedules')
          .insert({
            user_id: targetUserId,
            day_of_week,
            start_time,
            end_time,
            is_active
          })
          .select(`
            *,
            profiles!schedules_user_id_fkey(full_name, email)
          `)
          .single()

        if (error) {
          errors.push({
            day_of_week,
            error: error.message
          })
        } else {
          results.push(data)
        }
      } else if (operation === 'update') {
        // Upsert - update if exists, create if not
        const { data: existing } = await supabase
          .from('schedules')
          .select('id')
          .eq('user_id', targetUserId)
          .eq('day_of_week', day_of_week)
          .single()

        if (existing) {
          // Update existing
          const { data, error } = await supabase
            .from('schedules')
            .update({
              start_time,
              end_time,
              is_active
            })
            .eq('id', existing.id)
            .select(`
              *,
              profiles!schedules_user_id_fkey(full_name, email)
            `)
            .single()

          if (error) {
            errors.push({
              day_of_week,
              error: error.message
            })
          } else {
            results.push(data)
          }
        } else {
          // Create new
          const { data, error } = await supabase
            .from('schedules')
            .insert({
              user_id: targetUserId,
              day_of_week,
              start_time,
              end_time,
              is_active
            })
            .select(`
              *,
              profiles!schedules_user_id_fkey(full_name, email)
            `)
            .single()

          if (error) {
            errors.push({
              day_of_week,
              error: error.message
            })
          } else {
            results.push(data)
          }
        }
      }
    }

    const responseData: {
      data: typeof results;
      operation: typeof operation;
      processed: number;
      successful: number;
      failed: number;
      errors?: typeof errors;
    } = {
      data: results,
      operation,
      processed: schedules.length,
      successful: results.length,
      failed: errors.length
    }

    if (errors.length > 0) {
      responseData.errors = errors
    }

    const status = errors.length > 0 ? 207 : 201 // 207 Multi-Status if some failed

    return NextResponse.json(responseData, { status })
  } catch (error) {
    console.error('Error bulk processing schedules:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('user_id')
    const dayOfWeek = searchParams.get('day_of_week')

    // Determine target user
    const targetUserId = userId || user.id

    // Check permissions
    if (userId && userId !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role === 'employee') {
        return NextResponse.json(
          { error: 'Employees cannot delete schedules' },
          { status: 403 }
        )
      }

      if (userProfile?.role === 'team_leader') {
        // Check if target user is in the same team
        const { data: targetProfile } = await supabase
          .from('profiles')
          .select('team_id')
          .eq('id', userId)
          .single()

        if (targetProfile?.team_id !== userProfile.team_id) {
          return NextResponse.json(
            { error: 'Team leaders can only delete schedules for their team members' },
            { status: 403 }
          )
        }
      }
      // Admins can delete for anyone
    }

    let query = supabase
      .from('schedules')
      .delete()
      .eq('user_id', targetUserId)

    if (dayOfWeek !== null && dayOfWeek !== undefined) {
      const day = parseInt(dayOfWeek)
      if (day >= 0 && day <= 6) {
        query = query.eq('day_of_week', day)
      }
    }

    const { error, count } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      message: `Successfully deleted ${count || 0} schedule(s)`,
      deleted_count: count || 0
    })
  } catch (error) {
    console.error('Error bulk deleting schedules:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}