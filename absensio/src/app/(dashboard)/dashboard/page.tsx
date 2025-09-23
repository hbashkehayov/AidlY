'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { CardSkeleton } from '@/components/ui/page-loader'
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  FileText,
  AlertTriangle
} from 'lucide-react'

interface DashboardData {
  profile: {
    id: string
    email: string
    full_name?: string
    role: 'admin' | 'employee' | 'team_leader' | 'accountant'
    team_id?: string
    annual_leave_days: number
    used_leave_days: number
    availableDays: number
    teams?: {
      name: string
      team_leader_id?: string
    }
  }
  recentRequests: Array<{
    id: string
    start_date: string
    end_date: string
    type: string
    status: string
    created_at: string
  }>
  teamPendingRequests: Array<{
    id: string
    user_id: string
    start_date: string
    end_date: string
    type: string
    note?: string
    profiles: {
      full_name?: string
      email: string
    }
  }>
  teamSickNotes: Array<{
    id: string
    user_id: string
    file_url: string
    start_date: string
    end_date: string
    created_at: string
    profiles: {
      full_name?: string
      email: string
    }
  }>
}

export default function DashboardPage() {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { getCurrentUser } = useAppCache()
  
  const user = getCurrentUser()

  const fetchDashboardData = useCallback(async () => {
    if (!user) return

    try {
      setLoading(true)
      const response = await fetch('/api/dashboard/user-data', {
        headers: {
          'Cache-Control': 'no-cache'
        }
      })
      
      if (!response.ok) {
        throw new Error('Failed to load dashboard data')
      }

      const data = await response.json()
      setDashboardData(data)
      setError(null)
    } catch (err) {
      console.error('Dashboard loading error:', err)
      setError(err instanceof Error ? err.message : 'Failed to load dashboard')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    fetchDashboardData()
  }, [fetchDashboardData])

  const handleQuickAction = async (requestId: string, action: 'approve' | 'reject') => {
    try {
      const url = `/api/leave-requests/${requestId}/${action}`
      const body = action === 'reject' ? 
        JSON.stringify({ rejection_reason: 'Quick rejection from dashboard' }) : 
        undefined

      const response = await fetch(url, {
        method: 'POST',
        headers: action === 'reject' ? { 'Content-Type': 'application/json' } : undefined,
        body
      })

      if (response.ok) {
        // Optimistically update the UI
        setDashboardData(prev => {
          if (!prev) return prev
          return {
            ...prev,
            teamPendingRequests: prev.teamPendingRequests.filter(req => req.id !== requestId)
          }
        })
        
        // Refresh data in background
        setTimeout(fetchDashboardData, 1000)
      }
    } catch (error) {
      console.error(`Error ${action}ing request:`, error)
    }
  }

  if (!user && !loading) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <AlertTriangle className="h-12 w-12 mx-auto text-yellow-500 mb-4" />
          <h2 className="text-xl font-semibold mb-2">Authentication Required</h2>
          <p className="text-gray-600 mb-4">Please log in to view your dashboard.</p>
          <Link href="/login">
            <Button>Go to Login</Button>
          </Link>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <AlertTriangle className="h-12 w-12 mx-auto text-red-500 mb-4" />
          <h2 className="text-xl font-semibold mb-2">Error Loading Dashboard</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <Button onClick={fetchDashboardData}>Retry</Button>
        </div>
      </div>
    )
  }

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-800'
      case 'team_leader': return 'bg-blue-100 text-blue-800'
      case 'accountant': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'admin': return 'Administrator'
      case 'team_leader': return 'Team Leader'
      case 'accountant': return 'Accountant'
      case 'employee': return 'Employee'
      default: return role
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return 'bg-green-100 text-green-800'
      case 'rejected': return 'bg-red-100 text-red-800'
      default: return 'bg-yellow-100 text-yellow-800'
    }
  }

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'paid': return 'Платен отпуск'
      case 'unpaid': return 'Неплатен отпуск'
      case 'sick': return 'Болничен'
      default: return type
    }
  }

  if (loading || !dashboardData) {
    return (
      <div className="p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600 mt-1">Loading your dashboard...</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <div className="grid gap-8 grid-cols-1 lg:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    )
  }

  const { profile, recentRequests, teamPendingRequests, teamSickNotes } = dashboardData

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-600 mt-1">
              Welcome back, {profile.full_name || user.email.split('@')[0]}!
            </p>
          </div>
          <Badge className={getRoleColor(profile.role)}>
            {getRoleLabel(profile.role)}
          </Badge>
        </div>
      </div>

      <div className="space-y-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Available Leave</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-600">{profile.availableDays}</div>
              <p className="text-sm text-gray-600 mt-1">
                of {profile.annual_leave_days} annual days
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Used Leave</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-red-600">{profile.used_leave_days}</div>
              <p className="text-sm text-gray-600 mt-1">
                days used this year
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Pending Requests</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-blue-600">
                {recentRequests.filter(r => r.status === 'pending').length}
              </div>
              <p className="text-sm text-gray-600 mt-1">
                awaiting approval
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Grid */}
        <div className={`grid gap-8 ${profile.role === 'team_leader' ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1 lg:grid-cols-2'}`}>
          {/* Recent Leave Requests */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Recent Leave Requests</span>
                <Link href="/my-requests">
                  <Button variant="outline" size="sm">View All</Button>
                </Link>
              </CardTitle>
              <CardDescription>Your latest leave request activity</CardDescription>
            </CardHeader>
            <CardContent>
              {recentRequests && recentRequests.length > 0 ? (
                <div className="space-y-3">
                  {recentRequests.map((request) => (
                    <div key={request.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div>
                        <div className="font-medium text-sm">
                          {new Date(request.start_date).toLocaleDateString('bg-BG')} - {new Date(request.end_date).toLocaleDateString('bg-BG')}
                        </div>
                        <div className="text-xs text-gray-600">
                          {getTypeLabel(request.type)}
                        </div>
                      </div>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(request.status)}`}>
                        {request.status === 'pending' ? 'Pending' : request.status === 'approved' ? 'Approved' : 'Rejected'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <p>No leave requests yet</p>
                  <Link href="/leave-request">
                    <Button className="mt-2" size="sm">Request Leave</Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Team Leader: Pending Team Requests */}
          {profile.role === 'team_leader' && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>Team Pending Requests</span>
                  <Badge variant="outline" className="ml-2">
                    {teamPendingRequests.length}
                  </Badge>
                </CardTitle>
                <CardDescription>Leave requests from your team members</CardDescription>
              </CardHeader>
              <CardContent>
                {teamPendingRequests && teamPendingRequests.length > 0 ? (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {teamPendingRequests.slice(0, 5).map((request) => (
                      <div key={request.id} className="p-3 border rounded-lg space-y-2">
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="font-medium text-sm">
                              {request.profiles?.full_name || request.profiles?.email}
                            </div>
                            <div className="text-xs text-gray-500">
                              {new Date(request.start_date).toLocaleDateString('bg-BG')} - {new Date(request.end_date).toLocaleDateString('bg-BG')}
                            </div>
                          </div>
                          <Badge variant="outline" className="text-xs">
                            {getTypeLabel(request.type)}
                          </Badge>
                        </div>
                        {request.note && (
                          <div className="text-xs text-gray-600 italic">"{request.note}"</div>
                        )}
                        <div className="flex gap-2 mt-2">
                          <Button 
                            size="sm" 
                            variant="outline"
                            className="flex-1 text-green-600 hover:bg-green-50"
                            onClick={() => handleQuickAction(request.id, 'approve')}
                          >
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Approve
                          </Button>
                          <Button 
                            size="sm" 
                            variant="outline"
                            className="flex-1 text-red-600 hover:bg-red-50"
                            onClick={() => handleQuickAction(request.id, 'reject')}
                          >
                            <XCircle className="h-3 w-3 mr-1" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <Clock className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                    <p>No pending team requests</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Team Leader: Recent Team Sick Notes */}
          {profile.role === 'team_leader' && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>Team Sick Notes</span>
                  <Badge variant="outline" className="ml-2">
                    {teamSickNotes.length}
                  </Badge>
                </CardTitle>
                <CardDescription>Recent sick notes from your team</CardDescription>
              </CardHeader>
              <CardContent>
                {teamSickNotes && teamSickNotes.length > 0 ? (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {teamSickNotes.slice(0, 5).map((note) => (
                      <div key={note.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div>
                          <div className="font-medium text-sm">
                            {note.profiles?.full_name || note.profiles?.email}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(note.start_date).toLocaleDateString('bg-BG')} - {new Date(note.end_date).toLocaleDateString('bg-BG')}
                          </div>
                          <div className="text-xs text-gray-400">
                            Submitted {new Date(note.created_at).toLocaleDateString('bg-BG')}
                          </div>
                        </div>
                        <Link href={note.file_url} target="_blank">
                          <Button variant="ghost" size="sm" className="text-blue-600">
                            <FileText className="h-4 w-4" />
                          </Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <FileText className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                    <p>No recent sick notes</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Quick Actions */}
          <Card className={profile.role === 'team_leader' ? 'lg:col-span-3' : ''}>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
              <CardDescription>Common tasks and shortcuts</CardDescription>
            </CardHeader>
            <CardContent className={`${profile.role === 'team_leader' ? 'grid grid-cols-1 md:grid-cols-3 gap-3' : 'space-y-3'}`}>
              <Link href="/leave-request" className="block">
                <div className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                    </div>
                    <div>
                      <div className="font-medium">Request Leave</div>
                      <div className="text-sm text-gray-600">Submit a new leave request</div>
                    </div>
                  </div>
                </div>
              </Link>

              <Link href="/calendar" className="block">
                <div className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <div>
                      <div className="font-medium">View Calendar</div>
                      <div className="text-sm text-gray-600">Check team availability</div>
                    </div>
                  </div>
                </div>
              </Link>

              <Link href="/sick-notes" className="block">
                <div className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                      </svg>
                    </div>
                    <div>
                      <div className="font-medium">Upload Sick Note</div>
                      <div className="text-sm text-gray-600">Submit medical documentation</div>
                    </div>
                  </div>
                </div>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}