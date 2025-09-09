import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { calculateWorkingDays, getWorkingDaysInRange } from '@/lib/utils/working-days'

// Helper function to calculate actual working days absent for a period
function calculateWorkingDaysAbsent(leaves: any[], periodStart: string, periodEnd: string): number {
  const periodStartDate = new Date(periodStart)
  const periodEndDate = new Date(periodEnd)
  let totalDaysAbsent = 0

  for (const leave of leaves) {
    const leaveStart = new Date(leave.start_date)
    const leaveEnd = new Date(leave.end_date)

    // Find overlap between leave period and calculation period
    const overlapStart = new Date(Math.max(leaveStart.getTime(), periodStartDate.getTime()))
    const overlapEnd = new Date(Math.min(leaveEnd.getTime(), periodEndDate.getTime()))

    // If there's an overlap, calculate working days in that overlap
    if (overlapStart <= overlapEnd) {
      totalDaysAbsent += calculateWorkingDays(overlapStart, overlapEnd)
    }
  }

  return totalDaysAbsent
}

// Helper function to calculate total working days in a period
function getTotalWorkingDaysInPeriod(startDate: string, endDate: string): number {
  return calculateWorkingDays(new Date(startDate), new Date(endDate))
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user is admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Get query parameters for filtering
    const { searchParams } = new URL(request.url)
    const period = searchParams.get('period') || 'today' // 1week, 1month, 3months, 6months, year
    const teamId = searchParams.get('team_id') // specific team filter

    const today = new Date().toISOString().split('T')[0]
    const currentDate = new Date()

    // Calculate date ranges based on period
    let startDate: string, endDate: string
    switch (period) {
      case '1week':
        startDate = new Date(currentDate.getTime() - (7 * 24 * 60 * 60 * 1000)).toISOString().split('T')[0]
        endDate = today
        break
      case '1month':
        startDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, currentDate.getDate()).toISOString().split('T')[0]
        endDate = today
        break
      case '3months':
        startDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 3, 1).toISOString().split('T')[0]
        endDate = today
        break
      case '6months':
        startDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 6, 1).toISOString().split('T')[0]
        endDate = today
        break
      case 'year':
        startDate = new Date(currentDate.getFullYear(), 0, 1).toISOString().split('T')[0]
        endDate = today
        break
      default: // today
        startDate = today
        endDate = today
        break
    }

    // Get people on leave for the selected period with their profile information
    let onLeaveQuery = supabase
      .from('leave_requests')
      .select('*')
      .eq('status', 'approved')
      .lte('start_date', endDate)
      .gte('end_date', startDate)

    // Apply team filter if specified
    if (teamId && teamId !== 'all') {
      // We'll need to join with profiles to filter by team
      onLeaveQuery = supabase
        .from('leave_requests')
        .select(`
          *,
          profiles!leave_requests_user_id_fkey(team_id)
        `)
        .eq('status', 'approved')
        .lte('start_date', endDate)
        .gte('end_date', startDate)
        .eq('profiles.team_id', teamId)
    }

    const { data: onLeaveToday, error: leaveError } = await onLeaveQuery

    if (leaveError) {
      console.error('Error fetching leave data:', leaveError)
      return NextResponse.json({ error: 'Failed to fetch leave data: ' + leaveError.message }, { status: 500 })
    }

    // Get profiles for users on leave
    let enrichedOnLeave: any[] = []
    if (onLeaveToday && onLeaveToday.length > 0) {
      const userIds = onLeaveToday.map((leave: any) => leave.user_id)
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email, team_id')
        .in('id', userIds)

      const { data: teams } = await supabase
        .from('teams')
        .select('id, name')

      const teamsMap = teams ? Object.fromEntries(teams.map((t: any) => [t.id, t.name])) : {}
      const profilesMap = profiles ? Object.fromEntries(profiles.map((p: any) => [p.id, p])) : {}

      enrichedOnLeave = onLeaveToday.map((leave: any) => ({
        ...leave,
        profiles: profilesMap[leave.user_id] ? {
          ...profilesMap[leave.user_id],
          teams: profilesMap[leave.user_id].team_id ? { name: teamsMap[profilesMap[leave.user_id].team_id] || 'No team' } : null
        } : null
      }))
    }

    // Get all pending leave requests
    const { data: pendingRequests, error: pendingError } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })

    if (pendingError) {
      console.error('Error fetching pending requests:', pendingError)
    }

    // Enrich pending requests with profiles
    let enrichedPending: any[] = []
    if (pendingRequests && pendingRequests.length > 0) {
      const userIds = pendingRequests.map((req: any) => req.user_id)
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email, team_id')
        .in('id', userIds)

      const { data: teams } = await supabase
        .from('teams')
        .select('id, name')

      const teamsMap = teams ? Object.fromEntries(teams.map((t: any) => [t.id, t.name])) : {}
      const profilesMap = profiles ? Object.fromEntries(profiles.map((p: any) => [p.id, p])) : {}

      enrichedPending = pendingRequests.map((req: any) => ({
        ...req,
        profiles: profilesMap[req.user_id] ? {
          ...profilesMap[req.user_id],
          teams: profilesMap[req.user_id].team_id ? { name: teamsMap[profilesMap[req.user_id].team_id] || 'No team' } : null
        } : null
      }))
    }

    // Get recent sick notes
    const { data: sickNotes, error: sickNotesError } = await supabase
      .from('sick_notes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(5)

    if (sickNotesError) {
      console.error('Error fetching sick notes:', sickNotesError)
    }

    // Enrich sick notes with profiles
    let enrichedSickNotes: any[] = []
    if (sickNotes && sickNotes.length > 0) {
      const userIds = sickNotes.map((note: any) => note.user_id)
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email, team_id')
        .in('id', userIds)

      const { data: teams } = await supabase
        .from('teams')
        .select('id, name')

      const teamsMap = teams ? Object.fromEntries(teams.map((t: any) => [t.id, t.name])) : {}
      const profilesMap = profiles ? Object.fromEntries(profiles.map((p: any) => [p.id, p])) : {}

      enrichedSickNotes = sickNotes.map((note: any) => ({
        ...note,
        profiles: profilesMap[note.user_id] ? {
          ...profilesMap[note.user_id],
          teams: profilesMap[note.user_id].team_id ? { name: teamsMap[profilesMap[note.user_id].team_id] || 'No team' } : null
        } : null
      }))
    }

    // Get total employee count (filtered by team if specified)
    let employeeCountQuery = supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
    
    if (teamId && teamId !== 'all') {
      employeeCountQuery = employeeCountQuery.eq('team_id', teamId)
    }
    
    const { count: totalEmployees } = await employeeCountQuery

    // Calculate actual working days absent vs total working days available
    const totalWorkingDaysInPeriod = getTotalWorkingDaysInPeriod(startDate, endDate)
    const totalWorkingDaysAbsent = calculateWorkingDaysAbsent(onLeaveToday || [], startDate, endDate)
    const totalPossibleWorkingDays = totalWorkingDaysInPeriod * (totalEmployees || 0)
    const workforceAvailable = totalPossibleWorkingDays > 0 ? 
      ((totalPossibleWorkingDays - totalWorkingDaysAbsent) / totalPossibleWorkingDays * 100) : 100

    // Get historical data for trend analysis based on selected period
    const historicalData = []
    let segments = []
    let segmentFormat = ''
    
    // Define time segments based on selected period
    switch (period) {
      case 'today':
        // For today, show last 7 days
        for (let i = 6; i >= 0; i--) {
          const date = new Date(currentDate)
          date.setDate(currentDate.getDate() - i)
          segments.push({
            start: date.toISOString().split('T')[0],
            end: date.toISOString().split('T')[0],
            label: date.toLocaleDateString('en-US', { weekday: 'short' })
          })
        }
        segmentFormat = 'day'
        break
      
      case '1week':
        // For 1 week, show last 7 days
        for (let i = 6; i >= 0; i--) {
          const date = new Date(currentDate)
          date.setDate(currentDate.getDate() - i)
          segments.push({
            start: date.toISOString().split('T')[0],
            end: date.toISOString().split('T')[0],
            label: date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })
          })
        }
        segmentFormat = 'day'
        break
      
      case '1month':
        // For 1 month, show last 4 weeks
        for (let i = 3; i >= 0; i--) {
          const weekStart = new Date(currentDate)
          weekStart.setDate(currentDate.getDate() - (i * 7) - currentDate.getDay())
          const weekEnd = new Date(weekStart)
          weekEnd.setDate(weekStart.getDate() + 6)
          segments.push({
            start: weekStart.toISOString().split('T')[0],
            end: weekEnd.toISOString().split('T')[0],
            label: `Week ${4 - i}`
          })
        }
        segmentFormat = 'week'
        break
      
      case '3months':
        // For 3 months, show last 12 weeks
        for (let i = 11; i >= 0; i--) {
          const weekStart = new Date(currentDate)
          weekStart.setDate(currentDate.getDate() - (i * 7) - currentDate.getDay())
          const weekEnd = new Date(weekStart)
          weekEnd.setDate(weekStart.getDate() + 6)
          segments.push({
            start: weekStart.toISOString().split('T')[0],
            end: weekEnd.toISOString().split('T')[0],
            label: `W${12 - i}`
          })
        }
        segmentFormat = 'week'
        break
      
      case '6months':
        // For 6 months, show last 6 months
        for (let i = 5; i >= 0; i--) {
          const monthStart = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1)
          const monthEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() - i + 1, 0)
          segments.push({
            start: monthStart.toISOString().split('T')[0],
            end: monthEnd.toISOString().split('T')[0],
            label: monthStart.toLocaleDateString('en-US', { month: 'short' })
          })
        }
        segmentFormat = 'month'
        break
      
      case 'year':
        // For yearly, show last 12 months
        for (let i = 11; i >= 0; i--) {
          const monthStart = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1)
          const monthEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() - i + 1, 0)
          segments.push({
            start: monthStart.toISOString().split('T')[0],
            end: monthEnd.toISOString().split('T')[0],
            label: monthStart.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
          })
        }
        segmentFormat = 'month'
        break
    }

    // Calculate availability for each segment
    for (const segment of segments) {
      let segmentLeaveQuery = supabase
        .from('leave_requests')
        .select('user_id, start_date, end_date')
        .eq('status', 'approved')
        .lte('start_date', segment.end)
        .gte('end_date', segment.start)
      
      if (teamId && teamId !== 'all') {
        segmentLeaveQuery = supabase
          .from('leave_requests')
          .select(`
            user_id, start_date, end_date,
            profiles!leave_requests_user_id_fkey(team_id)
          `)
          .eq('status', 'approved')
          .lte('start_date', segment.end)
          .gte('end_date', segment.start)
          .eq('profiles.team_id', teamId)
      }
      
      const { data: segmentLeaves } = await segmentLeaveQuery
      
      // Calculate actual working days absent for this segment
      const segmentWorkingDays = getTotalWorkingDaysInPeriod(segment.start, segment.end)
      const segmentWorkingDaysAbsent = calculateWorkingDaysAbsent(segmentLeaves || [], segment.start, segment.end)
      const segmentTotalPossibleWorkingDays = segmentWorkingDays * (totalEmployees || 0)
      const segmentAvailability = segmentTotalPossibleWorkingDays > 0 ? 
        ((segmentTotalPossibleWorkingDays - segmentWorkingDaysAbsent) / segmentTotalPossibleWorkingDays * 100) : 100
      
      // Calculate unique employees affected (for reference)
      const uniqueSegmentUsers = new Set(segmentLeaves?.map((l: any) => l.user_id) || [])
      
      historicalData.push({
        period: segment.label,
        availabilityRate: parseFloat(segmentAvailability.toFixed(1)),
        employeesOnLeave: uniqueSegmentUsers.size,
        totalEmployees: totalEmployees || 0,
        segmentType: segmentFormat,
        workingDaysInPeriod: segmentWorkingDays,
        workingDaysAbsent: segmentWorkingDaysAbsent
      })
    }

    // Get team workforce distribution
    const { data: allTeams } = await supabase
      .from('teams')
      .select('id, name')
    
    const { data: allProfiles } = await supabase
      .from('profiles')
      .select('id, team_id')

    // Calculate team distribution using actual working days
    const teamDistribution = allTeams?.map((team: any) => {
      const teamMembers = allProfiles?.filter((p: any) => p.team_id === team.id) || []
      const teamLeavesInPeriod = enrichedOnLeave.filter((leave: any) => 
        leave.profiles?.team_id === team.id
      )
      
      // Calculate working days absent for this team
      const teamWorkingDaysAbsent = calculateWorkingDaysAbsent(teamLeavesInPeriod, startDate, endDate)
      const teamTotalPossibleWorkingDays = totalWorkingDaysInPeriod * teamMembers.length
      const teamAvailabilityRate = teamTotalPossibleWorkingDays > 0 ? 
        ((teamTotalPossibleWorkingDays - teamWorkingDaysAbsent) / teamTotalPossibleWorkingDays * 100) : 100
      
      // Count unique employees on leave (for reference)
      const uniqueTeamMembersOnLeave = new Set(teamLeavesInPeriod.map(leave => leave.user_id)).size

      return {
        id: team.id,
        name: team.name,
        totalMembers: teamMembers.length,
        available: teamMembers.length - uniqueTeamMembersOnLeave,
        onLeave: uniqueTeamMembersOnLeave,
        availabilityPercentage: teamAvailabilityRate.toFixed(1),
        workingDaysAbsent: teamWorkingDaysAbsent,
        totalPossibleWorkingDays: teamTotalPossibleWorkingDays
      }
    }) || []

    // Add unassigned employees (those without team) using working days calculation
    const unassignedMembers = allProfiles?.filter((p: any) => !p.team_id) || []
    const unassignedLeavesInPeriod = enrichedOnLeave.filter((leave: any) => 
      !leave.profiles?.team_id
    )
    
    if (unassignedMembers.length > 0) {
      const unassignedWorkingDaysAbsent = calculateWorkingDaysAbsent(unassignedLeavesInPeriod, startDate, endDate)
      const unassignedTotalPossibleWorkingDays = totalWorkingDaysInPeriod * unassignedMembers.length
      const unassignedAvailabilityRate = unassignedTotalPossibleWorkingDays > 0 ? 
        ((unassignedTotalPossibleWorkingDays - unassignedWorkingDaysAbsent) / unassignedTotalPossibleWorkingDays * 100) : 100
      
      const uniqueUnassignedOnLeave = new Set(unassignedLeavesInPeriod.map(leave => leave.user_id)).size
      
      teamDistribution.push({
        id: 'unassigned',
        name: 'Unassigned',
        totalMembers: unassignedMembers.length,
        available: unassignedMembers.length - uniqueUnassignedOnLeave,
        onLeave: uniqueUnassignedOnLeave,
        availabilityPercentage: unassignedAvailabilityRate.toFixed(1),
        workingDaysAbsent: unassignedWorkingDaysAbsent,
        totalPossibleWorkingDays: unassignedTotalPossibleWorkingDays
      })
    }

    return NextResponse.json({
      onLeaveToday: {
        count: enrichedOnLeave.length,
        details: enrichedOnLeave
      },
      pendingRequests: {
        count: enrichedPending.length,
        requests: enrichedPending
      },
      sickNotes: {
        count: enrichedSickNotes.length,
        recent: enrichedSickNotes
      },
      workforce: {
        totalEmployees: totalEmployees || 0,
        period: period,
        selectedTeam: teamId || 'all',
        current: {
          available: totalEmployees ? totalEmployees - new Set(onLeaveToday?.map((l: any) => l.user_id) || []).size : 0,
          percentage: workforceAvailable.toFixed(1),
          onLeave: new Set(onLeaveToday?.map((l: any) => l.user_id) || []).size,
          workingDaysInPeriod: totalWorkingDaysInPeriod,
          workingDaysAbsent: totalWorkingDaysAbsent,
          totalPossibleWorkingDays: totalPossibleWorkingDays
        },
        historical: historicalData,
        teamDistribution: teamDistribution,
        dateRange: {
          start: startDate,
          end: endDate
        }
      }
    })
  } catch (error) {
    console.error('Dashboard error:', error)
    return NextResponse.json(
      { error: 'Internal server error: ' + (error as Error).message },
      { status: 500 }
    )
  }
}