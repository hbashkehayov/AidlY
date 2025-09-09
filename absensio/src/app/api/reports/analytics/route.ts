import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import { format, subMonths, startOfMonth, endOfMonth, eachMonthOfInterval, differenceInBusinessDays, addMonths, startOfYear, endOfYear, differenceInDays } from 'date-fns'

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
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    if (!userProfile || !['admin', 'team_leader', 'accountant'].includes(userProfile.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    const period = searchParams.get('period') || '12months'
    const teamId = searchParams.get('team_id')

    // Calculate date ranges
    let startDate: Date
    let endDate = new Date()
    
    switch (period) {
      case '3months':
        startDate = subMonths(endDate, 3)
        break
      case '6months':
        startDate = subMonths(endDate, 6)
        break
      case '12months':
      default:
        startDate = subMonths(endDate, 12)
        break
    }

    // Apply role-based filtering
    let userFilter = ''
    if (userProfile.role === 'team_leader' && userProfile.team_id) {
      userFilter = `AND profiles.team_id = '${userProfile.team_id}'`
    } else if (teamId && userProfile.role === 'admin') {
      userFilter = `AND profiles.team_id = '${teamId}'`
    }

    // 1. Leave requests by month - fetch separately to avoid relationship issues
    const { data: monthlyLeaveRaw } = await supabase
      .from('leave_requests')
      .select('*')
      .gte('created_at', format(startDate, 'yyyy-MM-dd'))
      .lte('created_at', format(endDate, 'yyyy-MM-dd'))

    // Filter by team if needed by joining with profiles
    let filteredMonthlyLeave = monthlyLeaveRaw || []
    if (userProfile.role === 'team_leader' || teamId) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, team_id')
      
      const profileMap = new Map(profiles?.map(p => [p.id, p.team_id]) || [])
      
      if (userProfile.role === 'team_leader' && userProfile.team_id) {
        filteredMonthlyLeave = filteredMonthlyLeave.filter(req => 
          profileMap.get(req.user_id) === userProfile.team_id
        )
      } else if (teamId && userProfile.role === 'admin') {
        filteredMonthlyLeave = filteredMonthlyLeave.filter(req => 
          profileMap.get(req.user_id) === teamId
        )
      }
    }

    // 2. Leave requests by type
    const { data: leaveByTypeRaw } = await supabase
      .from('leave_requests')
      .select('type, user_id')
      .eq('status', 'approved')
      .gte('created_at', format(startDate, 'yyyy-MM-dd'))
      .lte('created_at', format(endDate, 'yyyy-MM-dd'))

    // Apply same filtering logic for leave by type
    let leaveByType = leaveByTypeRaw || []
    if (userProfile.role === 'team_leader' || teamId) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, team_id')
      
      const profileMap = new Map(profiles?.map(p => [p.id, p.team_id]) || [])
      
      if (userProfile.role === 'team_leader' && userProfile.team_id) {
        leaveByType = leaveByType.filter(req => 
          profileMap.get(req.user_id) === userProfile.team_id
        )
      } else if (teamId && userProfile.role === 'admin') {
        leaveByType = leaveByType.filter(req => 
          profileMap.get(req.user_id) === teamId
        )
      }
    }

    // 3. Team utilization stats
    const { data: teamStats } = await supabase
      .from('profiles')
      .select('team_id, annual_leave_days, used_leave_days')
      .not('team_id', 'is', null)

    const { data: teams } = await supabase
      .from('teams')
      .select('id, name')

    // Combine team stats with team names
    const teamStatsWithNames = teamStats?.map(profile => ({
      ...profile,
      teams: teams?.find(team => team.id === profile.team_id)
    })) || []

    // 4. Top leave months
    const { data: topMonthsRaw } = await supabase
      .from('leave_requests')
      .select('start_date, end_date, user_id')
      .eq('status', 'approved')
      .gte('start_date', format(startDate, 'yyyy-MM-dd'))
      .lte('start_date', format(endDate, 'yyyy-MM-dd'))

    // Apply same filtering for top months
    let topMonths = topMonthsRaw || []
    if (userProfile.role === 'team_leader' || teamId) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, team_id')
      
      const profileMap = new Map(profiles?.map(p => [p.id, p.team_id]) || [])
      
      if (userProfile.role === 'team_leader' && userProfile.team_id) {
        topMonths = topMonths.filter(req => 
          profileMap.get(req.user_id) === userProfile.team_id
        )
      } else if (teamId && userProfile.role === 'admin') {
        topMonths = topMonths.filter(req => 
          profileMap.get(req.user_id) === teamId
        )
      }
    }

    // 5. Current statistics - calculate manually
    const { data: allProfiles } = await supabase
      .from('profiles')
      .select('*')

    const { data: currentLeaveRequests } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('status', 'approved')
      .lte('start_date', format(new Date(), 'yyyy-MM-dd'))
      .gte('end_date', format(new Date(), 'yyyy-MM-dd'))

    const { data: pendingRequests } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('status', 'pending')

    const { data: allRequests } = await supabase
      .from('leave_requests')
      .select('*')
      .gte('created_at', format(startDate, 'yyyy-MM-dd'))

    const approvedCount = allRequests?.filter(r => r.status === 'approved').length || 0
    const totalRequests = allRequests?.length || 0

    const currentStats = {
      total_employees: allProfiles?.length || 0,
      currently_on_leave: currentLeaveRequests?.length || 0,
      pending_requests: pendingRequests?.length || 0,
      approval_rate: totalRequests > 0 ? Math.round((approvedCount / totalRequests) * 100) : 0,
      avg_leave_days: allProfiles && allProfiles.length > 0 ? Math.round(allProfiles.reduce((sum, p) => sum + (p.used_leave_days || 0), 0) / allProfiles.length) : 0,
      total_leave_days: allProfiles?.reduce((sum, p) => sum + (p.used_leave_days || 0), 0) || 0
    }

    // Process data for charts
    // Enhanced data processing
    const enhancedData = await processEnhancedAnalytics(
      supabase, 
      filteredMonthlyLeave, 
      leaveByType || [], 
      teamStatsWithNames, 
      topMonths || [], 
      currentStats, 
      startDate, 
      endDate,
      userProfile
    )

    const processedData = {
      // Monthly leave trend (for line chart)
      monthlyTrend: enhancedData.monthlyTrend,
      
      // Leave by type with costs (for pie chart)
      leaveByType: enhancedData.leaveByType,
      
      // Team utilization (for bar chart)
      teamUtilization: enhancedData.teamUtilization,
      
      // Popular leave months (for bar chart)
      popularMonths: enhancedData.popularMonths,
      
      // Enhanced key metrics (for stat cards)
      keyMetrics: enhancedData.keyMetrics,
      
      // New enhanced metrics
      leaveBreakdown: enhancedData.leaveBreakdown,
      costAnalysis: enhancedData.costAnalysis,
      absenteeismRate: enhancedData.absenteeismRate,
      departmentAnalysis: enhancedData.departmentAnalysis,
      trendAnalysis: enhancedData.trendAnalysis,
      highUsageEmployees: enhancedData.highUsageEmployees,
      upcomingAbsences: enhancedData.upcomingAbsences,
      workforceAvailability: enhancedData.workforceAvailability
    }

    return NextResponse.json({ 
      success: true,
      data: processedData,
      period,
      dateRange: {
        start: format(startDate, 'yyyy-MM-dd'),
        end: format(endDate, 'yyyy-MM-dd')
      }
    })

  } catch (error) {
    console.error('Error generating analytics:', error)
    return NextResponse.json(
      { error: 'Failed to generate analytics' },
      { status: 500 }
    )
  }
}

// Enhanced analytics processing function
async function processEnhancedAnalytics(
  supabase: any,
  monthlyLeave: any[],
  leaveByType: any[],
  teamStats: any[],
  topMonths: any[],
  currentStats: any,
  startDate: Date,
  endDate: Date,
  _userProfile: any
) {
  // Get additional data for enhanced analytics
  const { data: allLeaveRequests } = await supabase
    .from('leave_requests')
    .select('*')
    .eq('status', 'approved')
    .gte('start_date', format(startDate, 'yyyy-MM-dd'))
    .lte('end_date', format(endDate, 'yyyy-MM-dd'))

  const { data: allProfiles } = await supabase
    .from('profiles')
    .select('*, teams(name)')

  const { data: teams } = await supabase
    .from('teams')
    .select('*')

  // Calculate working days for the period
  const totalWorkingDays = differenceInBusinessDays(endDate, startDate)
  const totalEmployees = allProfiles?.length || 0
  const totalPossibleWorkingDays = totalWorkingDays * totalEmployees

  // Calculate leave days taken
  const totalLeaveDaysTaken = allLeaveRequests?.reduce((sum: number, req: any) => {
    const start = new Date(req.start_date)
    const end = new Date(req.end_date)
    return sum + (differenceInBusinessDays(end, start) + 1)
  }, 0) || 0

  // Enhanced monthly trend with more metrics
  const monthlyTrend = processMonthlyTrend(monthlyLeave, startDate, endDate)

  // Enhanced leave breakdown by type with costs
  const leaveBreakdown = processLeaveBreakdownWithCosts(allLeaveRequests || [], allProfiles || [])

  // Cost analysis
  const costAnalysis = calculateCostAnalysis(allLeaveRequests || [], allProfiles || [])

  // Absenteeism rate calculation
  const absenteeismRate = totalPossibleWorkingDays > 0 
    ? Math.round((totalLeaveDaysTaken / totalPossibleWorkingDays) * 100 * 100) / 100
    : 0

  // Department/team analysis
  const departmentAnalysis = processDepartmentAnalysis(allLeaveRequests || [], allProfiles || [], teams || [])

  // Enhanced trend analysis
  const trendAnalysis = processTrendAnalysis(monthlyLeave, startDate, endDate)

  // High usage employees with actual leave breakdown
  const highUsageEmployees = processHighUsageEmployeesWithBreakdown(allProfiles || [], allLeaveRequests || [])

  // Upcoming absences forecast
  const upcomingAbsences = await processUpcomingAbsences(supabase)

  // Workforce availability trends
  const workforceAvailability = calculateWorkforceAvailability(allLeaveRequests || [], totalEmployees, startDate, endDate)

  return {
    monthlyTrend,
    leaveByType: processLeaveByType(leaveByType),
    teamUtilization: processTeamUtilization(teamStats),
    popularMonths: processPopularMonths(topMonths),
    keyMetrics: {
      ...currentStats,
      totalLeaveDaysTaken,
      absenteeismRate,
      workforceAvailability: Math.round(((totalPossibleWorkingDays - totalLeaveDaysTaken) / totalPossibleWorkingDays) * 100)
    },
    leaveBreakdown,
    costAnalysis,
    absenteeismRate,
    departmentAnalysis,
    trendAnalysis,
    highUsageEmployees,
    upcomingAbsences,
    workforceAvailability
  }
}

// Enhanced helper functions
function processMonthlyTrend(data: any[], startDate: Date, endDate: Date) {
  const months = eachMonthOfInterval({ start: startOfMonth(startDate), end: endOfMonth(endDate) })
  
  return months.map(month => {
    const monthKey = format(month, 'yyyy-MM')
    const monthRequests = data.filter(d => {
      const createdDate = new Date(d.created_at)
      return format(createdDate, 'yyyy-MM') === monthKey
    })
    
    return {
      month: format(month, 'MMM yyyy'),
      approved: monthRequests.filter(r => r.status === 'approved').length,
      rejected: monthRequests.filter(r => r.status === 'rejected').length,
      pending: monthRequests.filter(r => r.status === 'pending').length,
      totalDays: monthRequests.reduce((sum, r) => {
        if (r.status === 'approved' && r.start_date && r.end_date) {
          const start = new Date(r.start_date)
          const end = new Date(r.end_date)
          const diffDays = differenceInBusinessDays(end, start) + 1
          return sum + diffDays
        }
        return sum
      }, 0)
    }
  })
}

function processLeaveBreakdownWithCosts(leaveRequests: any[], _profiles: any[]) {
  const avgDailySalary = 120 // Estimated average daily salary in Bulgaria (BGN)
  
  const breakdown = {
    paid: { days: 0, cost: 0, count: 0 },
    unpaid: { days: 0, cost: 0, count: 0 },
    sick: { days: 0, cost: 0, count: 0 },
    total: { days: 0, cost: 0, count: 0 }
  }

  leaveRequests.forEach(req => {
    const days = differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1
    const cost = req.type === 'paid' ? days * avgDailySalary : 0 // Only paid leave has direct cost
    
    if (breakdown[req.type as keyof typeof breakdown]) {
      breakdown[req.type as keyof typeof breakdown].days += days
      breakdown[req.type as keyof typeof breakdown].cost += cost
      breakdown[req.type as keyof typeof breakdown].count += 1
    }
    
    breakdown.total.days += days
    breakdown.total.cost += cost
    breakdown.total.count += 1
  })

  return breakdown
}

function calculateCostAnalysis(leaveRequests: any[], profiles: any[]) {
  const avgDailySalary = 120 // BGN
  const overtimeMultiplier = 1.5
  
  const paidLeaveCost = leaveRequests
    .filter(req => req.type === 'paid')
    .reduce((sum, req) => {
      const days = differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1
      return sum + (days * avgDailySalary)
    }, 0)

  const replacementCost = leaveRequests
    .filter(req => req.type !== 'unpaid') // Sick and paid leave might need replacements
    .reduce((sum, req) => {
      const days = differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1
      // Estimate 30% of absences need replacement workers
      return sum + (days * avgDailySalary * 0.3 * overtimeMultiplier)
    }, 0)

  return {
    paidLeaveCost: Math.round(paidLeaveCost),
    replacementCost: Math.round(replacementCost),
    totalCost: Math.round(paidLeaveCost + replacementCost),
    averageCostPerEmployee: profiles.length > 0 ? Math.round((paidLeaveCost + replacementCost) / profiles.length) : 0
  }
}

function processDepartmentAnalysis(leaveRequests: any[], profiles: any[], teams: any[]) {
  const departmentStats = teams.map(team => {
    const teamMembers = profiles.filter(p => p.team_id === team.id)
    const teamLeaveRequests = leaveRequests.filter(req => 
      teamMembers.some(member => member.id === req.user_id)
    )
    
    const totalDays = teamLeaveRequests.reduce((sum, req) => {
      return sum + (differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1)
    }, 0)
    
    const avgDailySalary = 120
    const cost = teamLeaveRequests
      .filter(req => req.type === 'paid')
      .reduce((sum, req) => {
        const days = differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1
        return sum + (days * avgDailySalary)
      }, 0)

    return {
      departmentName: team.name,
      employeeCount: teamMembers.length,
      totalLeaveDays: totalDays,
      averageDaysPerEmployee: teamMembers.length > 0 ? Math.round(totalDays / teamMembers.length * 10) / 10 : 0,
      totalCost: Math.round(cost),
      utilizationRate: teamMembers.length > 0 ? Math.round((totalDays / (teamMembers.length * 20)) * 100) : 0 // Assuming 20 annual leave days
    }
  })

  return departmentStats.sort((a, b) => b.totalLeaveDays - a.totalLeaveDays)
}

function processTrendAnalysis(monthlyLeave: any[], startDate: Date, endDate: Date) {
  const monthlyData = processMonthlyTrend(monthlyLeave, startDate, endDate)
  
  if (monthlyData.length < 2) return { trend: 'insufficient_data', changePercentage: 0 }
  
  const recent = monthlyData.slice(-3).reduce((sum, month) => sum + month.totalDays, 0) / 3
  const previous = monthlyData.slice(-6, -3).reduce((sum, month) => sum + month.totalDays, 0) / 3
  
  const changePercentage = previous > 0 ? Math.round(((recent - previous) / previous) * 100) : 0
  
  return {
    trend: changePercentage > 10 ? 'increasing' : changePercentage < -10 ? 'decreasing' : 'stable',
    changePercentage,
    recentAverage: Math.round(recent),
    previousAverage: Math.round(previous)
  }
}

function processHighUsageEmployeesWithBreakdown(profiles: any[], leaveRequests: any[]) {
  return profiles
    .map(profile => {
      // Get all leave requests for this employee
      const userLeaveRequests = leaveRequests.filter(req => req.user_id === profile.id)
      
      // Calculate actual breakdown by type
      const paidDays = userLeaveRequests
        .filter(req => req.type === 'paid')
        .reduce((sum, req) => sum + (differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1), 0)
      
      const unpaidDays = userLeaveRequests
        .filter(req => req.type === 'unpaid')
        .reduce((sum, req) => sum + (differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1), 0)
      
      const sickDays = userLeaveRequests
        .filter(req => req.type === 'sick')
        .reduce((sum, req) => sum + (differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1), 0)
      
      const totalUsedDays = paidDays + unpaidDays + sickDays
      const costImpact = paidDays * 120 // BGN per day for paid leave only
      
      return {
        id: profile.id,
        name: profile.full_name || profile.email,
        department: profile.teams?.name || 'No Team',
        usedDays: totalUsedDays,
        totalDays: profile.annual_leave_days || 20,
        paidDays,
        unpaidDays,
        sickDays,
        costImpact,
        utilizationRate: profile.annual_leave_days > 0 ? Math.round((totalUsedDays / profile.annual_leave_days) * 100) : 0,
        remainingDays: (profile.annual_leave_days || 20) - totalUsedDays
      }
    })
    .sort((a, b) => b.utilizationRate - a.utilizationRate)
    .slice(0, 15) // Get top 15 for better insights
}

async function processUpcomingAbsences(supabase: any) {
  const futureDate = addMonths(new Date(), 3) // Next 3 months
  
  const { data: upcomingRequests } = await supabase
    .from('leave_requests')
    .select('*, profiles(full_name, teams(name))')
    .eq('status', 'approved')
    .gte('start_date', format(new Date(), 'yyyy-MM-dd'))
    .lte('start_date', format(futureDate, 'yyyy-MM-dd'))
    .order('start_date', { ascending: true })

  const monthlyForecast = eachMonthOfInterval({ 
    start: startOfMonth(new Date()), 
    end: endOfMonth(futureDate) 
  }).map(month => {
    const monthKey = format(month, 'yyyy-MM')
    const monthRequests = upcomingRequests?.filter((req: any) => 
      format(new Date(req.start_date), 'yyyy-MM') === monthKey
    ) || []
    
    return {
      month: format(month, 'MMM yyyy'),
      requestCount: monthRequests.length,
      affectedEmployees: new Set(monthRequests.map((req: any) => req.user_id)).size,
      totalDays: monthRequests.reduce((sum: number, req: any) => {
        return sum + (differenceInBusinessDays(new Date(req.end_date), new Date(req.start_date)) + 1)
      }, 0)
    }
  })

  return {
    monthlyForecast,
    upcomingHighRisk: monthlyForecast.filter(month => month.requestCount > 5),
    totalUpcoming: upcomingRequests?.length || 0
  }
}

function calculateWorkforceAvailability(leaveRequests: any[], totalEmployees: number, startDate: Date, endDate: Date) {
  const months = eachMonthOfInterval({ start: startOfMonth(startDate), end: endOfMonth(endDate) })
  
  return months.map(month => {
    const monthRequests = leaveRequests.filter(req => {
      const reqStart = new Date(req.start_date)
      const reqEnd = new Date(req.end_date)
      return reqStart <= endOfMonth(month) && reqEnd >= startOfMonth(month)
    })
    
    const avgEmployeesOnLeave = monthRequests.length > 0 
      ? monthRequests.reduce((sum: number, req: any) => {
          const reqStart = new Date(req.start_date)
          const reqEnd = new Date(req.end_date)
          const monthStart = startOfMonth(month)
          const monthEnd = endOfMonth(month)
          
          const overlapStart = reqStart > monthStart ? reqStart : monthStart
          const overlapEnd = reqEnd < monthEnd ? reqEnd : monthEnd
          
          const overlap = Math.max(0, differenceInDays(overlapEnd, overlapStart) + 1)
          return sum + (overlap / 30) // Average days in month
        }, 0)
      : 0
    
    const availabilityRate = totalEmployees > 0 
      ? Math.round(((totalEmployees - avgEmployeesOnLeave) / totalEmployees) * 100)
      : 100
    
    return {
      month: format(month, 'MMM yyyy'),
      availabilityRate,
      employeesOnLeave: Math.round(avgEmployeesOnLeave)
    }
  })
}

function processLeaveByType(data: any[]) {
  const typeCounts = data.reduce((acc, item) => {
    acc[item.type] = (acc[item.type] || 0) + 1
    return acc
  }, {})

  return Object.entries(typeCounts).map(([type, count]) => ({
    type: type.charAt(0).toUpperCase() + type.slice(1),
    count,
    color: getTypeColor(type)
  }))
}

function processTeamUtilization(data: any[]) {
  const teamGroups = data.reduce((acc, profile) => {
    const teamName = profile.teams?.name || 'No Team'
    if (!acc[teamName]) {
      acc[teamName] = {
        name: teamName,
        totalDays: 0,
        usedDays: 0,
        employees: 0
      }
    }
    
    acc[teamName].totalDays += profile.annual_leave_days || 0
    acc[teamName].usedDays += profile.used_leave_days || 0
    acc[teamName].employees += 1
    
    return acc
  }, {})

  return Object.values(teamGroups).map((team: any) => ({
    ...team,
    utilizationRate: team.totalDays > 0 ? Math.round((team.usedDays / team.totalDays) * 100) : 0,
    avgDaysPerEmployee: team.employees > 0 ? Math.round(team.usedDays / team.employees) : 0
  }))
}

function processPopularMonths(data: any[]) {
  const monthCounts = data.reduce((acc, request) => {
    const month = format(new Date(request.start_date), 'MMM')
    acc[month] = (acc[month] || 0) + 1
    return acc
  }, {})

  return Object.entries(monthCounts)
    .map(([month, count]) => ({ month, count }))
    .sort((a: any, b: any) => b.count - a.count)
    .slice(0, 6)
}

function getTypeColor(type: string) {
  const colors = {
    paid: '#3b82f6',
    unpaid: '#ef4444', 
    sick: '#f59e0b'
  }
  return colors[type as keyof typeof colors] || '#6b7280'
}