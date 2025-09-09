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

    // Check if user is accountant or admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['accountant', 'admin'].includes(profile.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Get query parameters for filtering
    const { searchParams } = new URL(request.url)
    const period = searchParams.get('period') || '1month' // 1week, 1month, 3months, 6months, year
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

    // Get people absent TODAY specifically
    let todayAbsentQuery = supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(id, full_name, email, team_id)
      `)
      .eq('status', 'approved')
      .lte('start_date', today)
      .gte('end_date', today)

    // Apply team filter if specified
    if (teamId && teamId !== 'all') {
      todayAbsentQuery = todayAbsentQuery.eq('profiles.team_id', teamId)
    }

    const { data: todayAbsent, error: todayAbsentError } = await todayAbsentQuery

    if (todayAbsentError) {
      console.error('Error fetching today absent data:', todayAbsentError)
      return NextResponse.json({ error: 'Failed to fetch absence data: ' + todayAbsentError.message }, { status: 500 })
    }

    // Get team information for absent employees
    let enrichedTodayAbsent: any[] = []
    if (todayAbsent && todayAbsent.length > 0) {
      const teamIds = [...new Set(todayAbsent.map((leave: any) => leave.profiles?.team_id).filter(Boolean))]
      
      let teams: any[] = []
      if (teamIds.length > 0) {
        const { data: teamData } = await supabase
          .from('teams')
          .select('id, name')
          .in('id', teamIds)
        teams = teamData || []
      }

      const teamsMap = Object.fromEntries(teams.map((t: any) => [t.id, t.name]))

      enrichedTodayAbsent = todayAbsent.map((leave: any) => ({
        ...leave,
        profiles: {
          ...leave.profiles,
          teams: leave.profiles?.team_id ? { name: teamsMap[leave.profiles.team_id] || 'No team' } : { name: 'No team' }
        }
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

    // Get all leave requests for the specified period for workforce trends
    let workforceLeaveQuery = supabase
      .from('leave_requests')
      .select('user_id, start_date, end_date, type')
      .eq('status', 'approved')
      .lte('start_date', endDate)
      .gte('end_date', startDate)

    if (teamId && teamId !== 'all') {
      workforceLeaveQuery = supabase
        .from('leave_requests')
        .select(`
          user_id, start_date, end_date, type,
          profiles!leave_requests_user_id_fkey(team_id)
        `)
        .eq('status', 'approved')
        .lte('start_date', endDate)
        .gte('end_date', startDate)
        .eq('profiles.team_id', teamId)
    }

    const { data: workforceLeaves } = await workforceLeaveQuery

    // Calculate workforce availability metrics
    const totalWorkingDaysInPeriod = getTotalWorkingDaysInPeriod(startDate, endDate)
    const totalWorkingDaysAbsent = calculateWorkingDaysAbsent(workforceLeaves || [], startDate, endDate)
    const totalPossibleWorkingDays = totalWorkingDaysInPeriod * (totalEmployees || 0)
    const workforceAvailable = totalPossibleWorkingDays > 0 ? 
      ((totalPossibleWorkingDays - totalWorkingDaysAbsent) / totalPossibleWorkingDays * 100) : 100

    // Get historical data for trend analysis
    const historicalData = []
    let segments = []
    
    // Define time segments based on selected period
    switch (period) {
      case '1week':
        // Show last 7 days
        for (let i = 6; i >= 0; i--) {
          const date = new Date(currentDate)
          date.setDate(currentDate.getDate() - i)
          segments.push({
            start: date.toISOString().split('T')[0],
            end: date.toISOString().split('T')[0],
            label: date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })
          })
        }
        break
      
      case '1month':
        // Show last 4 weeks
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
        break
      
      case '3months':
        // Show last 3 months
        for (let i = 2; i >= 0; i--) {
          const monthStart = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1)
          const monthEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() - i + 1, 0)
          segments.push({
            start: monthStart.toISOString().split('T')[0],
            end: monthEnd.toISOString().split('T')[0],
            label: monthStart.toLocaleDateString('en-US', { month: 'short' })
          })
        }
        break
      
      case '6months':
        // Show last 6 months
        for (let i = 5; i >= 0; i--) {
          const monthStart = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1)
          const monthEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() - i + 1, 0)
          segments.push({
            start: monthStart.toISOString().split('T')[0],
            end: monthEnd.toISOString().split('T')[0],
            label: monthStart.toLocaleDateString('en-US', { month: 'short' })
          })
        }
        break
      
      case 'year':
        // Show last 12 months
        for (let i = 11; i >= 0; i--) {
          const monthStart = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1)
          const monthEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() - i + 1, 0)
          segments.push({
            start: monthStart.toISOString().split('T')[0],
            end: monthEnd.toISOString().split('T')[0],
            label: monthStart.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
          })
        }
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
      
      const segmentWorkingDays = getTotalWorkingDaysInPeriod(segment.start, segment.end)
      const segmentWorkingDaysAbsent = calculateWorkingDaysAbsent(segmentLeaves || [], segment.start, segment.end)
      const segmentTotalPossibleWorkingDays = segmentWorkingDays * (totalEmployees || 0)
      const segmentAvailability = segmentTotalPossibleWorkingDays > 0 ? 
        ((segmentTotalPossibleWorkingDays - segmentWorkingDaysAbsent) / segmentTotalPossibleWorkingDays * 100) : 100
      
      const uniqueSegmentUsers = new Set(segmentLeaves?.map((l: any) => l.user_id) || [])
      
      historicalData.push({
        period: segment.label,
        availabilityRate: parseFloat(segmentAvailability.toFixed(1)),
        employeesOnLeave: uniqueSegmentUsers.size,
        totalEmployees: totalEmployees || 0
      })
    }

    // Get recent sick notes (last 30 days)
    const thirtyDaysAgo = new Date(currentDate.getTime() - (30 * 24 * 60 * 60 * 1000)).toISOString().split('T')[0]
    
    let sickNotesQuery = supabase
      .from('sick_notes')
      .select(`
        *,
        profiles!sick_notes_user_id_fkey(id, full_name, email, team_id)
      `)
      .gte('created_at', thirtyDaysAgo)
      .order('created_at', { ascending: false })
      .limit(10)

    if (teamId && teamId !== 'all') {
      sickNotesQuery = sickNotesQuery.eq('profiles.team_id', teamId)
    }

    const { data: sickNotes, error: sickNotesError } = await sickNotesQuery

    if (sickNotesError) {
      console.error('Error fetching sick notes:', sickNotesError)
    }

    // Enrich sick notes with team information
    let enrichedSickNotes: any[] = []
    if (sickNotes && sickNotes.length > 0) {
      const teamIds = [...new Set(sickNotes.map((note: any) => note.profiles?.team_id).filter(Boolean))]
      
      let teams: any[] = []
      if (teamIds.length > 0) {
        const { data: teamData } = await supabase
          .from('teams')
          .select('id, name')
          .in('id', teamIds)
        teams = teamData || []
      }

      const teamsMap = Object.fromEntries(teams.map((t: any) => [t.id, t.name]))

      enrichedSickNotes = sickNotes.map((note: any) => ({
        ...note,
        profiles: {
          ...note.profiles,
          teams: note.profiles?.team_id ? { name: teamsMap[note.profiles.team_id] || 'No team' } : { name: 'No team' }
        }
      }))
    }

    // Get team list for filters
    const { data: teams } = await supabase
      .from('teams')
      .select('id, name')
      .order('name')

    return NextResponse.json({
      todayAbsent: {
        count: enrichedTodayAbsent.length,
        details: enrichedTodayAbsent
      },
      workforce: {
        totalEmployees: totalEmployees || 0,
        period: period,
        selectedTeam: teamId || 'all',
        current: {
          available: totalEmployees ? totalEmployees - new Set(todayAbsent?.map((l: any) => l.user_id) || []).size : 0,
          percentage: workforceAvailable.toFixed(1),
          onLeave: new Set(todayAbsent?.map((l: any) => l.user_id) || []).size
        },
        historical: historicalData,
        dateRange: {
          start: startDate,
          end: endDate
        }
      },
      sickNotes: {
        count: enrichedSickNotes.length,
        recent: enrichedSickNotes
      },
      teams: teams || []
    })
  } catch (error) {
    console.error('Accountant dashboard error:', error)
    return NextResponse.json(
      { error: 'Internal server error: ' + (error as Error).message },
      { status: 500 }
    )
  }
}