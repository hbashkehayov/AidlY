'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectItem } from '@/components/ui/select'
import { createClient } from '@/lib/supabase/client'
import { CardSkeleton } from '@/components/ui/page-loader'
import { 
  Users, 
  FileText,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Activity,
  UserX,
  TrendingUp
} from 'lucide-react'

interface AccountantDashboardData {
  todayAbsent: {
    count: number
    details: any[]
  }
  workforce: {
    totalEmployees: number
    period: string
    selectedTeam: string
    current: {
      available: number
      percentage: string
      onLeave: number
    }
    historical: Array<{
      period: string
      availabilityRate: number
      employeesOnLeave: number
      totalEmployees: number
    }>
    dateRange: {
      start: string
      end: string
    }
  }
  sickNotes: {
    count: number
    recent: any[]
  }
  teams: Array<{
    id: string
    name: string
  }>
}

export default function AccountantDashboardPage() {
  const [data, setData] = useState<AccountantDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [workforceLoading, setWorkforceLoading] = useState(false)
  const [showTodayDetails, setShowTodayDetails] = useState(false)
  const [workforcePeriod, setWorkforcePeriod] = useState<'1week' | '1month' | '3months' | '6months' | 'year'>('1month')
  const [selectedTeam, setSelectedTeam] = useState<string>('all')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function loadAccountantData() {
      try {
        // Check if user is accountant or admin
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single()

        if (!profile || !['accountant', 'admin'].includes(profile.role)) {
          router.push('/dashboard')
          return
        }

        // Fetch accountant dashboard data with filters
        const params = new URLSearchParams({
          period: workforcePeriod,
          ...(selectedTeam !== 'all' && { team_id: selectedTeam })
        })
        
        const response = await fetch(`/api/dashboard/accountant-stats?${params}`)
        if (!response.ok) throw new Error('Failed to fetch data')
        
        const dashboardData = await response.json()
        setData(dashboardData)
      } catch (error) {
        console.error('Error loading accountant dashboard:', error)
      } finally {
        setLoading(false)
      }
    }

    loadAccountantData()
  }, [supabase, router])

  // Separate effect for workforce data to optimize filter changes
  useEffect(() => {
    async function refreshWorkforceData() {
      if (!data) return // Don't load workforce data until initial data is loaded
      
      setWorkforceLoading(true)
      try {
        const params = new URLSearchParams({
          period: workforcePeriod,
          ...(selectedTeam !== 'all' && { team_id: selectedTeam })
        })
        
        const response = await fetch(`/api/dashboard/accountant-stats?${params}`)
        if (!response.ok) throw new Error('Failed to fetch workforce data')
        
        const workforceData = await response.json()
        
        // Update data
        setData(workforceData)
      } catch (error) {
        console.error('Error refreshing workforce data:', error)
      } finally {
        setWorkforceLoading(false)
      }
    }

    // Only refresh if we have initial data and filters have actually changed
    if (data && (workforcePeriod !== data.workforce?.period || selectedTeam !== data.workforce?.selectedTeam)) {
      refreshWorkforceData()
    }
  }, [workforcePeriod, selectedTeam]) // Remove data dependency to prevent infinite loop

  if (loading) {
    return (
      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="p-6">
        <div className="text-center text-gray-500">Failed to load dashboard data</div>
      </div>
    )
  }

  const getPeriodLabel = (period: string) => {
    switch(period) {
      case '1week': return 'Last Week'
      case '1month': return 'Last Month'
      case '3months': return 'Last 3 Months'
      case '6months': return 'Last 6 Months' 
      case 'year': return 'Current Year'
      default: return 'Today'
    }
  }

  const getTeamLabel = (teamId: string) => {
    if (teamId === 'all') return 'All Teams'
    const team = data.teams.find(t => t.id === teamId)
    return team ? team.name : 'Unknown Team'
  }

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'paid': return 'Платен отпуск'
      case 'unpaid': return 'Неплатен отпуск'
      case 'sick': return 'Болничен'
      default: return type
    }
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Accountant Dashboard</h1>
          <p className="text-gray-600 mt-1">Financial overview and workforce metrics</p>
        </div>
        
        {/* Quick Action Buttons */}
        <div className="flex gap-2">
          <Link href="/reports">
            <Button variant="outline" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Generate Reports
            </Button>
          </Link>
          <Link href="/sick-notes">
            <Button variant="outline" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              View Sick Notes
            </Button>
          </Link>
        </div>
      </div>

      {/* Top Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Who is Absent Today */}
        <Card className="relative overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Absent Today</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between">
              <div className="text-3xl font-bold text-red-600">{data.todayAbsent.count}</div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowTodayDetails(!showTodayDetails)}
                className="text-xs"
              >
                {showTodayDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                Details
              </Button>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              employees absent today
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {data.workforce.totalEmployees} total employees
            </p>
          </CardContent>
        </Card>

        {/* Workforce Available */}
        <Card className="relative overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Workforce Available</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between">
              <div className="text-3xl font-bold text-green-600">{data.workforce.current.percentage}%</div>
              <Users className="h-5 w-5 text-green-500" />
            </div>
            <p className="text-sm text-gray-600 mt-1">
              {data.workforce.current.available} working today
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {data.workforce.current.onLeave} on leave
            </p>
          </CardContent>
        </Card>

        {/* Recent Sick Notes */}
        <Card className="relative overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Recent Sick Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between">
              <div className="text-3xl font-bold text-orange-600">{data.sickNotes.count}</div>
              <FileText className="h-5 w-5 text-orange-500" />
            </div>
            <p className="text-sm text-gray-600 mt-1">
              submitted this month
            </p>
            <p className="text-xs text-gray-500 mt-1">
              medical documentation
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Details of people absent today (expandable) */}
      {showTodayDetails && data.todayAbsent.details.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <UserX className="h-5 w-5 text-red-600" />
              Employees Absent Today
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.todayAbsent.details.map((leave: any) => (
                <div key={leave.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <div className="font-medium">{leave.profiles?.full_name || leave.profiles?.email}</div>
                    <div className="text-sm text-gray-600">
                      {leave.profiles?.teams?.name || 'No team'} • {getTypeLabel(leave.type)}
                    </div>
                    <div className="text-xs text-gray-500">
                      {new Date(leave.start_date).toLocaleDateString()} - {new Date(leave.end_date).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge variant={leave.type === 'sick' ? 'destructive' : leave.type === 'paid' ? 'default' : 'secondary'}>
                    {leave.type}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Workforce Availability Trends */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-600" />
              Workforce Availability Trends
            </CardTitle>
            <CardDescription>Track workforce availability patterns over time</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Filter Interface */}
              <div className="flex flex-col sm:flex-row gap-4 p-4 bg-gray-50 rounded-xl">
                <div className="flex-1">
                  <label className="text-sm font-medium text-gray-700 mb-2 block">Time Period</label>
                  <Select
                    value={workforcePeriod}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setWorkforcePeriod(e.target.value as any)}
                    className="w-full"
                  >
                    <SelectItem value="1week">1 Week</SelectItem>
                    <SelectItem value="1month">1 Month</SelectItem>
                    <SelectItem value="3months">3 Months</SelectItem>
                    <SelectItem value="6months">6 Months</SelectItem>
                    <SelectItem value="year">Current Year</SelectItem>
                  </Select>
                </div>
                <div className="flex-1">
                  <label className="text-sm font-medium text-gray-700 mb-2 block">Team Filter</label>
                  <Select
                    value={selectedTeam}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedTeam(e.target.value)}
                    className="w-full"
                  >
                    <SelectItem value="all">All Teams</SelectItem>
                    {data.teams.map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name}
                      </SelectItem>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Current Status Banner */}
              <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold mb-1">
                      {getPeriodLabel(workforcePeriod)} • {getTeamLabel(selectedTeam)}
                    </h3>
                    <p className="text-blue-100">Current workforce availability</p>
                  </div>
                  <div className="text-right">
                    <div className="text-4xl font-bold mb-1">
                      {data.workforce.current.percentage}%
                      {workforceLoading && (
                        <div className="inline-block ml-2 animate-spin rounded-full h-6 w-6 border-2 border-white border-t-transparent"></div>
                      )}
                    </div>
                    <div className="text-blue-100">
                      {data.workforce.current.available} available • {data.workforce.current.onLeave} on leave
                    </div>
                  </div>
                </div>
              </div>

              {/* Chart */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-semibold text-gray-800">
                    Availability Trends
                  </h4>
                  <div className="flex items-center gap-4 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                      <span className="text-gray-600">Optimal (90%+)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                      <span className="text-gray-600">Warning (75-89%)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                      <span className="text-gray-600">Critical (&lt;75%)</span>
                    </div>
                  </div>
                </div>

                <div className={`transition-opacity duration-300 ${workforceLoading ? 'opacity-50' : 'opacity-100'}`}>
                  <div className="bg-white p-6 rounded-lg border border-gray-200">
                    <div className="flex items-end justify-between h-64 gap-2">
                      {data.workforce.historical.map((segment, index) => (
                        <div key={index} className="flex-1 flex flex-col items-center justify-end h-full group">
                          {/* Bar */}
                          <div className="relative w-full flex justify-center mb-2">
                            <div 
                              className={`w-12 rounded-t-lg transition-all duration-500 hover:scale-105 cursor-pointer shadow-sm ${
                                segment.availabilityRate >= 90 
                                  ? 'bg-gradient-to-t from-green-400 to-green-500' :
                                segment.availabilityRate >= 75 
                                  ? 'bg-gradient-to-t from-yellow-400 to-yellow-500' 
                                  : 'bg-gradient-to-t from-red-400 to-red-500'
                              }`}
                              style={{ 
                                height: `${Math.max(segment.availabilityRate * 0.01 * 200, 8)}px` 
                              }}
                            >
                              {/* Tooltip on hover */}
                              <div className="absolute -top-16 left-1/2 transform -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-gray-800 text-white px-3 py-2 rounded-lg text-xs whitespace-nowrap z-10">
                                <div className="font-medium">{segment.availabilityRate}% Available</div>
                                <div>{segment.totalEmployees - segment.employeesOnLeave} of {segment.totalEmployees} employees</div>
                                <div className="text-gray-300">{segment.employeesOnLeave} on leave</div>
                              </div>
                            </div>
                          </div>
                          
                          {/* Value on bar */}
                          <div className="text-sm font-bold text-gray-800 mb-1">
                            {segment.availabilityRate}%
                          </div>
                          
                          {/* Period label */}
                          <div className="text-xs text-gray-500 text-center transform -rotate-0 max-w-full truncate">
                            {segment.period}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Summary Statistics */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4">
                  <div className="text-center p-3 bg-gray-50 rounded-lg">
                    <div className="text-2xl font-bold text-gray-800">{data.workforce.totalEmployees}</div>
                    <div className="text-sm text-gray-600">Total Employees</div>
                  </div>
                  <div className="text-center p-3 bg-green-50 rounded-lg">
                    <div className="text-2xl font-bold text-green-600">{data.workforce.current.available}</div>
                    <div className="text-sm text-gray-600">Currently Available</div>
                  </div>
                  <div className="text-center p-3 bg-red-50 rounded-lg">
                    <div className="text-2xl font-bold text-red-600">{data.workforce.current.onLeave}</div>
                    <div className="text-sm text-gray-600">On Leave</div>
                  </div>
                  <div className="text-center p-3 bg-blue-50 rounded-lg">
                    <div className={`text-2xl font-bold ${
                      parseFloat(data.workforce.current.percentage) >= 90 ? 'text-green-600' :
                      parseFloat(data.workforce.current.percentage) >= 75 ? 'text-yellow-600' : 'text-red-600'
                    }`}>
                      {parseFloat(data.workforce.current.percentage) >= 90 ? 'Optimal' :
                       parseFloat(data.workforce.current.percentage) >= 75 ? 'Warning' : 'Critical'}
                    </div>
                    <div className="text-sm text-gray-600">Status</div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Recent Sick Notes */}
        <Card className="h-[600px]">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-red-600" />
                Recent Sick Notes
              </span>
              <Link href="/sick-notes">
                <Button variant="outline" size="sm">View All</Button>
              </Link>
            </CardTitle>
            <CardDescription>Latest medical documentation submitted</CardDescription>
          </CardHeader>
          <CardContent className="h-full pb-6">
            {data.sickNotes.recent.length > 0 ? (
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {data.sickNotes.recent.map((note: any) => (
                  <div key={note.id} className="flex items-center justify-between p-3 bg-gradient-to-r from-red-50 to-orange-50 rounded-lg border border-red-100 hover:shadow-sm transition-shadow">
                    <div className="flex-1">
                      <div className="font-medium text-sm text-gray-900">
                        {note.profiles?.full_name || note.profiles?.email}
                      </div>
                      <div className="text-xs text-gray-600 mt-1">
                        {note.profiles?.teams?.name || 'No team'}
                      </div>
                      <div className="text-xs text-gray-600 mt-1">
                        {new Date(note.start_date).toLocaleDateString()} - {new Date(note.end_date).toLocaleDateString()}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        Submitted {new Date(note.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <Link href={note.file_url} target="_blank">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="text-blue-600 hover:bg-blue-50 h-8 w-8 p-0 rounded-full"
                      >
                        <FileText className="h-4 w-4" />
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-72 text-gray-500">
                <FileText className="h-12 w-12 mx-auto mb-3 text-gray-400" />
                <p className="text-base font-medium">No recent sick notes</p>
                <p className="text-sm">All medical documentation is current</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Frequently used accounting tasks</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link href="/reports">
              <Button variant="outline" className="w-full h-24 flex flex-col items-center justify-center gap-2">
                <FileText className="h-6 w-6" />
                <span className="text-sm">Generate Reports</span>
              </Button>
            </Link>
            <Link href="/sick-notes">
              <Button variant="outline" className="w-full h-24 flex flex-col items-center justify-center gap-2">
                <FileText className="h-6 w-6" />
                <span className="text-sm">Sick Notes</span>
              </Button>
            </Link>
            <Link href="/calendar">
              <Button variant="outline" className="w-full h-24 flex flex-col items-center justify-center gap-2">
                <Activity className="h-6 w-6" />
                <span className="text-sm">Leave Calendar</span>
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}