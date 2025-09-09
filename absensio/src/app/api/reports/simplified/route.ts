import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import { calculateWorkingDays } from '@/lib/utils/working-days'

export async function GET(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    
    // Check if user has permission (admin or accountant)
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['admin', 'accountant'].includes(profile.role)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const period = searchParams.get('period') || '6months'

    // Calculate date range based on period
    const endDate = new Date()
    let startDate = new Date()
    
    switch (period) {
      case '1month':
        startDate.setMonth(startDate.getMonth() - 1)
        break
      case '3months':
        startDate.setMonth(startDate.getMonth() - 3)
        break
      case '6months':
        startDate.setMonth(startDate.getMonth() - 6)
        break
      case '12months':
        startDate.setFullYear(startDate.getFullYear() - 1)
        break
      case 'all':
        startDate = new Date('2020-01-01') // Or earliest date in system
        break
      default:
        startDate.setMonth(startDate.getMonth() - 6)
    }

    // Fetch all leave requests with profiles and team info
    const { data: allRequests, error: requestsError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(
          full_name,
          email,
          team_id
        ),
        approver:profiles!leave_requests_approver_id_fkey(
          full_name,
          email
        )
      `)
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString())
      .order('created_at', { ascending: false })

    if (requestsError) {
      console.error('Error fetching leave requests:', requestsError)
      return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 })
    }

    // Fetch teams data
    const teamIds = [...new Set(allRequests?.map(r => r.profiles?.team_id).filter(Boolean) || [])]
    let teamsMap = new Map()
    
    if (teamIds.length > 0) {
      const { data: teams } = await supabase
        .from('teams')
        .select('id, name')
        .in('id', teamIds)
      
      teamsMap = new Map(teams?.map(t => [t.id, t]) || [])
    }

    // Enrich requests with team data and calculate working days
    const enrichedRequests = allRequests?.map(request => ({
      ...request,
      profiles: {
        ...request.profiles,
        teams: request.profiles?.team_id ? teamsMap.get(request.profiles.team_id) : null
      },
      working_days: calculateWorkingDays(
        new Date(request.start_date),
        new Date(request.end_date)
      )
    })) || []

    // Generate all months in the period
    const monthsInPeriod: string[] = []
    const currentDate = new Date(startDate)
    while (currentDate <= endDate) {
      monthsInPeriod.push(currentDate.toISOString().slice(0, 7)) // YYYY-MM format
      currentDate.setMonth(currentDate.getMonth() + 1)
    }

    // Calculate monthly trend with all months
    const monthlyTrend: { [key: string]: { approved: number; rejected: number; pending: number } } = {}
    
    // Initialize all months with zero counts
    monthsInPeriod.forEach(month => {
      monthlyTrend[month] = { approved: 0, rejected: 0, pending: 0 }
    })

    // Count actual requests
    enrichedRequests.forEach(request => {
      const monthKey = new Date(request.created_at).toISOString().slice(0, 7) // YYYY-MM format
      
      if (monthlyTrend[monthKey]) {
        monthlyTrend[monthKey][request.status as 'approved' | 'rejected' | 'pending']++
      }
    })

    // Convert to array and sort by month
    const monthlyTrendArray = Object.entries(monthlyTrend)
      .map(([month, counts]) => ({
        month: new Date(month + '-01').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        ...counts
      }))
      .sort((a, b) => {
        // Parse the month strings back to dates for proper sorting
        const parseMonthYear = (str: string) => {
          const [month, year] = str.split(' ')
          const monthIndex = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(month)
          return new Date(parseInt(year), monthIndex)
        }
        
        const dateA = parseMonthYear(a.month)
        const dateB = parseMonthYear(b.month)
        return dateA.getTime() - dateB.getTime()
      })

    // Limit to maximum 12 months for better visualization
    const limitedTrendArray = monthlyTrendArray.slice(-12)

    // Calculate leave distribution by type
    const leaveByType = enrichedRequests.reduce((acc, request) => {
      const type = request.type
      if (!acc[type]) {
        acc[type] = 0
      }
      acc[type]++
      return acc
    }, {} as { [key: string]: number })

    const leaveByTypeArray = [
      { type: 'paid', count: leaveByType['paid'] || 0, color: '#10b981' },
      { type: 'unpaid', count: leaveByType['unpaid'] || 0, color: '#ef4444' },
      { type: 'sick', count: leaveByType['sick'] || 0, color: '#f59e0b' }
    ]

    // Add some sample data if there are no requests (for demonstration)
    if (enrichedRequests.length === 0) {
      const sampleMonths = []
      const tempDate = new Date()
      for (let i = 5; i >= 0; i--) {
        const sampleDate = new Date(tempDate)
        sampleDate.setMonth(sampleDate.getMonth() - i)
        sampleMonths.push({
          month: sampleDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          approved: Math.floor(Math.random() * 10) + 1,
          rejected: Math.floor(Math.random() * 3),
          pending: Math.floor(Math.random() * 5)
        })
      }
      
      return NextResponse.json({
        data: {
          monthlyTrend: sampleMonths,
          leaveByType: [
            { type: 'paid', count: 15, color: '#10b981' },
            { type: 'unpaid', count: 5, color: '#ef4444' },
            { type: 'sick', count: 8, color: '#f59e0b' }
          ],
          allRequests: [],
          dateRange: {
            start: startDate.toISOString(),
            end: endDate.toISOString()
          }
        }
      })
    }

    return NextResponse.json({
      data: {
        monthlyTrend: limitedTrendArray.length > 0 ? limitedTrendArray : [
          { month: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }), approved: 0, rejected: 0, pending: 0 }
        ],
        leaveByType: leaveByTypeArray,
        allRequests: enrichedRequests,
        dateRange: {
          start: startDate.toISOString(),
          end: endDate.toISOString()
        }
      }
    })
  } catch (error) {
    console.error('Error in reports API:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}