'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Select, SelectItem } from '@/components/ui/select'
import { createClient } from '@/lib/supabase/client'
import { CardSkeleton } from '@/components/ui/page-loader'
import { 
  Users, 
  UserPlus, 
  Building2, 
  Calendar, 
  FileText,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle,
  XCircle,
  Clock,
  Activity
} from 'lucide-react'

interface AdminDashboardData {
  onLeaveToday: {
    count: number
    details: any[]
  }
  pendingRequests: {
    count: number
    requests: any[]
  }
  sickNotes: {
    count: number
    recent: any[]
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
      segmentType: string
    }>
    teamDistribution: Array<{
      id: string
      name: string
      totalMembers: number
      available: number
      onLeave: number
      availabilityPercentage: string
    }>
    dateRange: {
      start: string
      end: string
    }
  }
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [workforceLoading, setWorkforceLoading] = useState(false)
  const [showTodayDetails, setShowTodayDetails] = useState(false)
  const [workforcePeriod, setWorkforcePeriod] = useState<'today' | '1week' | '1month' | '3months' | '6months' | 'year'>('1month')
  const [selectedTeam, setSelectedTeam] = useState<string>('all')
  const [teams, setTeams] = useState<Array<{id: string, name: string}>>([])
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function loadAdminData() {
      try {
        // Check if user is admin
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

        if (profile?.role !== 'admin') {
          router.push('/dashboard')
          return
        }

        // Fetch teams first
        const teamsResponse = await fetch('/api/teams')
        if (teamsResponse.ok) {
          const teamsResult = await teamsResponse.json()
          setTeams(teamsResult.data || [])
        }

        // Fetch admin dashboard data with filters
        const params = new URLSearchParams({
          period: workforcePeriod,
          ...(selectedTeam !== 'all' && { team_id: selectedTeam })
        })
        
        const response = await fetch(`/api/dashboard/admin-stats?${params}`)
        if (!response.ok) throw new Error('Failed to fetch data')
        
        const dashboardData = await response.json()
        setData(dashboardData)
      } catch (error) {
        console.error('Error loading admin dashboard:', error)
      } finally {
        setLoading(false)
      }
    }

    loadAdminData()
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
        
        const response = await fetch(`/api/dashboard/admin-stats?${params}`)
        if (!response.ok) throw new Error('Failed to fetch workforce data')
        
        const workforceData = await response.json()
        
        // Update only workforce-related data
        setData(prevData => prevData ? {
          ...prevData,
          workforce: workforceData.workforce
        } : null)
      } catch (error) {
        console.error('Error refreshing workforce data:', error)
      } finally {
        setWorkforceLoading(false)
      }
    }

    refreshWorkforceData()
  }, [workforcePeriod, selectedTeam, data?.onLeaveToday]) // Re-run when filters change or initial data loads

  const handleApproveRequest = async (requestId: string) => {
    try {
      const response = await fetch(`/api/leave-requests/${requestId}/approve`, {
        method: 'POST',
      })
      if (response.ok) {
        // Reload data
        window.location.reload()
      }
    } catch (error) {
      console.error('Error approving request:', error)
    }
  }

  const handleRejectRequest = async (requestId: string) => {
    const reason = prompt('Please provide a reason for rejection:')
    if (!reason) return

    try {
      const response = await fetch(`/api/leave-requests/${requestId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason })
      })
      if (response.ok) {
        // Reload data
        window.location.reload()
      }
    } catch (error) {
      console.error('Error rejecting request:', error)
    }
  }

  if (loading) {
    return (
      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <CardSkeleton />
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
    const team = teams.find(t => t.id === teamId)
    return team ? team.name : 'Unknown Team'
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="text-gray-600 mt-1">Manage your organization efficiently</p>
        </div>
        
        {/* Quick Action Buttons */}
        <div className="flex gap-2">
          <Link href="/admin/users">
            <Button variant="outline" className="flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              Users Management
            </Button>
          </Link>
          <Link href="/admin/teams">
            <Button variant="outline" className="flex items-center gap-2">
              <Building2 className="h-4 w-4" />
              Teams Management
            </Button>
          </Link>
        </div>
      </div>

      {/* Top Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* People on Leave */}
        <Card className="relative overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Current Leave Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between">
              <div className="text-3xl font-bold text-orange-600">{data.onLeaveToday.count}</div>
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
              employees currently on leave
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {data.workforce.totalEmployees} total employees
            </p>
          </CardContent>
        </Card>

        {/* Workforce Available with Tooltip */}
        <Tooltip delayDuration={300}>
          <TooltipTrigger asChild>
            <Card className="relative overflow-hidden cursor-help">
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
                  Hover for team breakdown
                </p>
              </CardContent>
            </Card>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="w-80">
            <div className="space-y-3">
              <div className="font-medium text-gray-900 border-b pb-2">
                Team Distribution Today
              </div>
              {data.workforce.teamDistribution.map((team) => (
                <div key={team.id} className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-gray-700">{team.name}</span>
                      <span className="text-sm font-semibold text-gray-900">{team.availabilityPercentage}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className={`h-2 rounded-full ${
                          parseFloat(team.availabilityPercentage) >= 90 ? 'bg-green-500' :
                          parseFloat(team.availabilityPercentage) >= 75 ? 'bg-yellow-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${team.availabilityPercentage}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      {team.available} of {team.totalMembers} available
                      {team.onLeave > 0 && ` (${team.onLeave} on leave)`}
                    </p>
                  </div>
                </div>
              ))}
              <div className="border-t pt-2 text-xs text-gray-500">
                <strong>Total:</strong> {data.workforce.current.available} of {data.workforce.totalEmployees} employees available
              </div>
            </div>
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Details of people on leave today (expandable) */}
      {showTodayDetails && data.onLeaveToday.details.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Employees on Leave Today</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.onLeaveToday.details.map((leave: any) => (
                <div key={leave.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <div className="font-medium">{leave.profiles?.full_name || leave.profiles?.email}</div>
                    <div className="text-sm text-gray-600">
                      {leave.profiles?.teams?.name || 'No team'} • {leave.type} leave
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
        {/* Advanced Workforce Analytics - Clean Bar Graph */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-blue-600" />
              Workforce Availability Trends
            </CardTitle>
            <CardDescription>Visual insights into workforce patterns and availability over time</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Clean Filter Interface */}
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
                    {teams.map((team) => (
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

              {/* Modern Bar Chart */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-semibold text-gray-800">
                    {data.workforce.historical[0]?.segmentType === 'day' ? 'Daily Availability Trends' :
                     data.workforce.historical[0]?.segmentType === 'week' ? 'Weekly Availability Trends' :
                     'Monthly Availability Trends'}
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
                                  ? 'bg-gradient-to-t from-green-400 to-green-500 hover:from-green-500 hover:to-green-600' :
                                segment.availabilityRate >= 75 
                                  ? 'bg-gradient-to-t from-yellow-400 to-yellow-500 hover:from-yellow-500 hover:to-yellow-600' 
                                  : 'bg-gradient-to-t from-red-400 to-red-500 hover:from-red-500 hover:to-red-600'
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
                  <div className="text-center p-3 bg-orange-50 rounded-lg">
                    <div className="text-2xl font-bold text-orange-600">{data.workforce.current.onLeave}</div>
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

        {/* Right Column - Stacked Components with Increased Height */}
        <div className="lg:col-span-1 space-y-6">
          {/* Pending Leave Requests - Increased Height */}
          <Card className="h-96">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  Pending Requests
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                    {data.pendingRequests.count}
                  </Badge>
                  <Link href="/team-requests">
                    <Button variant="outline" size="sm">View All</Button>
                  </Link>
                </div>
              </CardTitle>
              <CardDescription>Leave requests awaiting approval</CardDescription>
            </CardHeader>
            <CardContent className="h-full pb-6">
              {data.pendingRequests.requests.length > 0 ? (
                <div className="space-y-3 max-h-72 overflow-y-auto">
                  {data.pendingRequests.requests.slice(0, 6).map((request: any) => (
                    <div key={request.id} className="p-3 border border-gray-200 rounded-lg space-y-2 hover:shadow-sm transition-shadow">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="font-medium text-sm text-gray-900">
                            {request.profiles?.full_name || request.profiles?.email}
                          </div>
                          <div className="text-xs text-gray-600 mt-1">
                            {new Date(request.start_date).toLocaleDateString()} - {new Date(request.end_date).toLocaleDateString()}
                          </div>
                          {request.note && (
                            <div className="text-xs text-gray-500 mt-1 italic line-clamp-2">
                              "{request.note}"
                            </div>
                          )}
                        </div>
                        <Badge variant="outline" className={`ml-2 text-xs ${
                          request.type === 'paid' ? 'bg-green-50 text-green-700 border-green-200' :
                          request.type === 'sick' ? 'bg-red-50 text-red-700 border-red-200' :
                          'bg-gray-50 text-gray-700 border-gray-200'
                        }`}>
                          {request.type}
                        </Badge>
                      </div>
                      <div className="flex gap-2">
                        <Button 
                          size="sm" 
                          className="flex-1 bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 h-8 text-xs"
                          onClick={() => handleApproveRequest(request.id)}
                        >
                          <CheckCircle className="h-3 w-3 mr-1" />
                          Approve
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline"
                          className="flex-1 text-red-600 hover:bg-red-50 border-red-200 h-8 text-xs"
                          onClick={() => handleRejectRequest(request.id)}
                        >
                          <XCircle className="h-3 w-3 mr-1" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-72 text-gray-500">
                  <Clock className="h-12 w-12 mx-auto mb-3 text-gray-400" />
                  <p className="text-base font-medium">No pending requests</p>
                  <p className="text-sm">All leave requests are up to date</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Sick Notes - Increased Height */}
          <Card className="h-96">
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
                <div className="space-y-3 max-h-72 overflow-y-auto">
                  {data.sickNotes.recent.slice(0, 8).map((note: any) => (
                    <div key={note.id} className="flex items-center justify-between p-3 bg-gradient-to-r from-red-50 to-orange-50 rounded-lg border border-red-100 hover:shadow-sm transition-shadow">
                      <div className="flex-1">
                        <div className="font-medium text-sm text-gray-900">
                          {note.profiles?.full_name || note.profiles?.email}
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
      </div>

      {/* Additional Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Frequently used administrative tasks</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Link href="/admin/users">
              <Button variant="outline" className="w-full h-24 flex flex-col items-center justify-center gap-2">
                <Users className="h-6 w-6" />
                <span className="text-sm">Manage Users</span>
              </Button>
            </Link>
            <Link href="/admin/teams">
              <Button variant="outline" className="w-full h-24 flex flex-col items-center justify-center gap-2">
                <Building2 className="h-6 w-6" />
                <span className="text-sm">Manage Teams</span>
              </Button>
            </Link>
            <Link href="/reports">
              <Button variant="outline" className="w-full h-24 flex flex-col items-center justify-center gap-2">
                <FileText className="h-6 w-6" />
                <span className="text-sm">View Reports</span>
              </Button>
            </Link>
            <Link href="/calendar">
              <Button variant="outline" className="w-full h-24 flex flex-col items-center justify-center gap-2">
                <Calendar className="h-6 w-6" />
                <span className="text-sm">Leave Calendar</span>
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}