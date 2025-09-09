import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import { sendEmail, emailTemplates } from '@/lib/email/resend'
import { calculateWorkingDays } from '@/lib/utils/working-days'

export async function GET(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    
    const status = searchParams.get('status')
    const userId = searchParams.get('user_id')
    const teamId = searchParams.get('team_id')
    const startDate = searchParams.get('start_date')
    const endDate = searchParams.get('end_date')
    
    let query = supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email, team_id),
        approver:profiles!leave_requests_approver_id_fkey(full_name, email)
      `)
      .order('created_at', { ascending: false })

    // Apply filters
    if (status) {
      query = query.eq('status', status)
    }
    
    if (userId) {
      query = query.eq('user_id', userId)
    }

    // Filter by team - join with profiles to get team_id
    if (teamId) {
      query = query.eq('profiles.team_id', teamId)
    }
    
    if (startDate) {
      query = query.gte('start_date', startDate)
    }
    
    if (endDate) {
      query = query.lte('end_date', endDate)
    }

    const { data, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Enrich the data with team information
    if (data && data.length > 0) {
      // Get unique team IDs
      const teamIds = [...new Set(data.map(req => req.profiles?.team_id).filter(Boolean))]
      
      if (teamIds.length > 0) {
        // Fetch team data
        const { data: teams } = await supabase
          .from('teams')
          .select('id, name, description')
          .in('id', teamIds)
        
        // Create team lookup map
        const teamMap = new Map(teams?.map(team => [team.id, team]) || [])
        
        // Enrich each request with team data
        data.forEach(request => {
          if (request.profiles?.team_id && teamMap.has(request.profiles.team_id)) {
            request.profiles.teams = teamMap.get(request.profiles.team_id)
          }
        })
      }
    }

    return NextResponse.json({ data })
  } catch (error) {
    console.error('Error fetching leave requests:', error)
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

    const body = await request.json()
    const { type, start_date, end_date, note } = body

    // Validate required fields
    if (!type || !start_date || !end_date) {
      return NextResponse.json(
        { error: 'Missing required fields: type, start_date, end_date' },
        { status: 400 }
      )
    }

    // Validate date format and logic
    const startDate = new Date(start_date)
    const endDate = new Date(end_date)
    
    // Check for invalid date objects
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return NextResponse.json(
        { error: 'Invalid date format. Please use YYYY-MM-DD format.' },
        { status: 400 }
      )
    }
    
    if (startDate >= endDate) {
      return NextResponse.json(
        { error: 'End date must be after start date' },
        { status: 400 }
      )
    }

    // Compare dates only (ignore time) to allow same-day submissions
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    startDate.setHours(0, 0, 0, 0)
    
    if (startDate < today) {
      return NextResponse.json(
        { error: 'Cannot request leave for past dates' },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    // Check if user has enough leave days (for paid leave)
    if (type === 'paid') {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('annual_leave_days, used_leave_days')
        .eq('id', user.id as any)
        .single()

      if (profileError || !profile) {
        return NextResponse.json({ error: profileError?.message || 'Profile not found' }, { status: 500 })
      }

      const requestedDays = calculateWorkingDays(startDate, endDate)
      const availableDays = (profile as any).annual_leave_days as any - (profile as any).used_leave_days as any

      if (requestedDays > availableDays) {
        return NextResponse.json(
          { 
            error: `Insufficient leave days. Requested: ${requestedDays}, Available: ${availableDays}` 
          },
          { status: 400 }
        )
      }
    }

    // Check team leave limits
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('team_id')
      .eq('id', user.id as any)
      .single()

    if (userProfile && (userProfile as any).team_id as any) {
      const { data: teamLeaveCount } = await (supabase as any)
        .rpc('check_team_leave_limit', {
          p_team_id: (userProfile as any).team_id as any,
          p_start_date: start_date,
          p_end_date: end_date,
          p_exclude_user_id: user.id as any
        })

      const { data: team } = await supabase
        .from('teams')
        .select('max_on_leave')
        .eq('id', (userProfile as any).team_id as any)
        .single()

      if (team && teamLeaveCount !== null && teamLeaveCount >= (team as any).max_on_leave as any) {
        return NextResponse.json(
          { 
            error: `Team leave limit exceeded. Maximum ${(team as any).max_on_leave as any} people can be on leave during this period.` 
          },
          { status: 400 }
        )
      }
    }

    // Create leave request - auto-approve sick leaves
    const isAutoApproved = type === 'sick'
    const requestData = {
      user_id: user.id as any,
      type,
      start_date,
      end_date,
      note,
      status: isAutoApproved ? 'approved' : 'pending',
      ...(isAutoApproved && { 
        approver_id: user.id, // Self-approved for sick leaves
        approved_at: new Date().toISOString()
      })
    } as any

    const { data, error } = await supabase
      .from('leave_requests')
      .insert(requestData)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Send email notifications based on leave type
    try {
      if (isAutoApproved) {
        // For auto-approved sick leaves, send different notifications
        // Get employee profile for notifications
        const { data: employee } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .single()

        const days = calculateWorkingDays(startDate, endDate)

        // Notify admins and accountants about approved sick leave
        const { data: adminsAndAccountants } = await supabase
          .from('profiles')
          .select('email, full_name')
          .in('role', ['admin', 'accountant'])

        if (adminsAndAccountants && adminsAndAccountants.length > 0) {
          for (const recipient of adminsAndAccountants) {
            // Use approved email template for sick leaves
            const emailData = emailTemplates.leaveApproved({
              employeeName: (employee as any).full_name || user.email || 'Employee',
              approverName: 'System (Auto-approved)',
              type: 'sick',
              startDate: start_date,
              endDate: end_date,
              days
            })

            await sendEmail({
              to: (recipient as any).email,
              ...emailData
            })
          }
        }
      } else {
        // For regular leaves requiring approval, send submission notifications
        // Get team leader information
        if (userProfile && (userProfile as any).team_id) {
          const { data: team } = await supabase
            .from('teams')
            .select('team_leader_id')
            .eq('id', (userProfile as any).team_id)
            .single()

          if (team && (team as any).team_leader_id) {
            // Get team leader profile
            const { data: teamLeader } = await supabase
              .from('profiles')
              .select('email, full_name')
              .eq('id', (team as any).team_leader_id)
              .single()

            // Get employee profile
            const { data: employee } = await supabase
              .from('profiles')
              .select('full_name')
              .eq('id', user.id)
              .single()

            if (teamLeader && employee) {
              // Calculate number of days
              const days = calculateWorkingDays(startDate, endDate)

              // Send email to team leader
              const emailData = emailTemplates.leaveRequestSubmitted({
                employeeName: (employee as any).full_name || user.email || 'Employee',
                teamLeaderName: (teamLeader as any).full_name || 'Team Leader',
                type: type as 'paid' | 'unpaid' | 'sick',
                startDate: start_date,
                endDate: end_date,
                days,
                note
              })

              await sendEmail({
                to: (teamLeader as any).email,
                ...emailData
              })
            }
          }
        }

        // Also notify admins for pending requests
        const { data: admins } = await supabase
          .from('profiles')
          .select('email, full_name')
          .eq('role', 'admin')

        if (admins && admins.length > 0) {
          const { data: employee } = await supabase
            .from('profiles')
            .select('full_name')
            .eq('id', user.id)
            .single()

          const days = calculateWorkingDays(startDate, endDate)

          for (const admin of admins) {
            const emailData = emailTemplates.leaveRequestSubmitted({
              employeeName: (employee as any).full_name || user.email || 'Employee',
              teamLeaderName: (admin as any).full_name || 'Administrator',
              type: type as 'paid' | 'unpaid' | 'sick',
              startDate: start_date,
              endDate: end_date,
              days,
              note
            })

            await sendEmail({
              to: (admin as any).email,
              ...emailData
            })
          }
        }
      }
    } catch (emailError) {
      // Log email error but don't fail the request
      console.error('Error sending notification emails:', emailError)
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('Error creating leave request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}