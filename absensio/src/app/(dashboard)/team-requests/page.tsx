'use client'

import { useState, useEffect } from 'react'
import { format, parseISO } from 'date-fns'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createClient } from '@/lib/supabase/client'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { calculateWorkingDays } from '@/lib/utils/working-days'
import { 
  Clock, 
  CheckCircle, 
  XCircle, 
  Filter,
  Search,
  Eye,
  UserCheck,
  UserX,
  Calendar,
  AlertCircle,
  FileText,
  Download,
  Archive,
  CheckSquare
} from 'lucide-react'

interface LeaveRequest {
  id: string
  user_id: string
  type: 'paid' | 'unpaid' | 'sick'
  start_date: string
  end_date: string
  status: 'pending' | 'approved' | 'rejected'
  note: string
  rejection_reason?: string
  created_at: string
  approved_at?: string
  metadata?: any
  profiles: {
    full_name: string
    email: string
    team_id: string
  }
  approver?: {
    full_name: string
    email: string
  }
}

interface TeamStats {
  total: number
  pending: number
  approved: number
  rejected: number
}

export default function TeamRequestsPage() {
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [filteredRequests, setFilteredRequests] = useState<LeaveRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<TeamStats>({ total: 0, pending: 0, approved: 0, rejected: 0 })
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [teamFilter, setTeamFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null)
  const [showDetailsDialog, setShowDetailsDialog] = useState(false)
  const [showApprovalDialog, setShowApprovalDialog] = useState(false)
  const [showRejectionDialog, setShowRejectionDialog] = useState(false)
  const [showBulkApprovalDialog, setShowBulkApprovalDialog] = useState(false)
  const [showBulkRejectionDialog, setShowBulkRejectionDialog] = useState(false)
  const [showArchiveDialog, setShowArchiveDialog] = useState(false)
  const [rejectionReason, setRejectionReason] = useState('')
  const [bulkRejectionReason, setBulkRejectionReason] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [selectedRequestIds, setSelectedRequestIds] = useState<Set<string>>(new Set())
  const [showArchived, setShowArchived] = useState(false)

  const { getCurrentUser, getTeams } = useAppCache()
  const currentUser = getCurrentUser()
  const teams = getTeams()

  // Get teams that the current user can manage
  const getVisibleTeams = () => {
    if (!currentUser) return []
    
    switch (currentUser.role) {
      case 'admin':
        return teams
      case 'team_leader':
        return teams.filter(team => team.team_leader_id === currentUser.id || team.id === currentUser.team_id)
      default:
        return []
    }
  }

  const visibleTeams = getVisibleTeams()

  useEffect(() => {
    if (currentUser && (currentUser.role === 'admin' || currentUser.role === 'team_leader')) {
      fetchRequests()
    }
  }, [currentUser, showArchived])

  useEffect(() => {
    filterRequests()
  }, [requests, statusFilter, typeFilter, teamFilter, searchTerm])

  const fetchRequests = async () => {
    setLoading(true)
    setError('')
    setSelectedRequestIds(new Set())

    try {
      const params: any = {}
      
      // Apply role-based filtering
      if (currentUser?.role === 'team_leader' && currentUser.team_id) {
        params.team_id = currentUser.team_id
      }

      const queryParams = new URLSearchParams(params)
      const response = await fetch(`/api/leave-requests?${queryParams}`)
      
      if (!response.ok) {
        throw new Error('Failed to fetch requests')
      }

      const result = await response.json()
      let fetchedRequests = result.data || []
      
      // Filter out archived requests unless showing archived
      if (!showArchived) {
        fetchedRequests = fetchedRequests.filter((r: LeaveRequest) => !r.metadata?.archived)
      } else {
        fetchedRequests = fetchedRequests.filter((r: LeaveRequest) => r.metadata?.archived === true)
      }
      
      setRequests(fetchedRequests)
      
      // Calculate stats
      const stats: TeamStats = {
        total: fetchedRequests.length,
        pending: fetchedRequests.filter((r: LeaveRequest) => r.status === 'pending').length,
        approved: fetchedRequests.filter((r: LeaveRequest) => r.status === 'approved').length,
        rejected: fetchedRequests.filter((r: LeaveRequest) => r.status === 'rejected').length
      }
      setStats(stats)
    } catch (error) {
      console.error('Error fetching requests:', error)
      setError('Failed to load leave requests')
    } finally {
      setLoading(false)
    }
  }

  const filterRequests = () => {
    let filtered = [...requests]

    // Status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(r => r.status === statusFilter)
    }

    // Type filter
    if (typeFilter !== 'all') {
      filtered = filtered.filter(r => r.type === typeFilter)
    }

    // Team filter (only for admins)
    if (teamFilter !== 'all' && currentUser?.role === 'admin') {
      filtered = filtered.filter(r => r.profiles.team_id === teamFilter)
    }

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(r => 
        r.profiles.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.profiles.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.note?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    setFilteredRequests(filtered)
  }

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const allIds = new Set(filteredRequests.map(r => r.id))
      setSelectedRequestIds(allIds)
    } else {
      setSelectedRequestIds(new Set())
    }
  }

  const handleSelectRequest = (requestId: string, checked: boolean) => {
    const newSelected = new Set(selectedRequestIds)
    if (checked) {
      newSelected.add(requestId)
    } else {
      newSelected.delete(requestId)
    }
    setSelectedRequestIds(newSelected)
  }

  const getSelectedRequests = () => {
    return filteredRequests.filter(r => selectedRequestIds.has(r.id))
  }

  const handleBulkAction = async (action: 'approve' | 'reject' | 'archive') => {
    const selectedRequests = getSelectedRequests()
    
    if (selectedRequests.length === 0) {
      setError('No requests selected')
      return
    }

    setActionLoading(true)
    setError('')
    setSuccess('')

    try {
      const requestBody: any = {
        action,
        requestIds: Array.from(selectedRequestIds)
      }

      if (action === 'reject') {
        requestBody.rejectionReason = bulkRejectionReason
      }

      const response = await fetch('/api/leave-requests/bulk-actions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      })

      const result = await response.json()

      if (!response.ok) {
        setError(result.error || `Failed to ${action} requests`)
        return
      }

      setSuccess(result.message || `Successfully ${action}ed ${selectedRequests.length} request(s)`)
      setSelectedRequestIds(new Set())
      setShowBulkApprovalDialog(false)
      setShowBulkRejectionDialog(false)
      setShowArchiveDialog(false)
      setBulkRejectionReason('')
      
      // Refresh the requests list
      fetchRequests()
    } catch (error) {
      console.error(`Error ${action}ing requests:`, error)
      setError('An unexpected error occurred')
    } finally {
      setActionLoading(false)
    }
  }

  const handleApprove = async (request: LeaveRequest) => {
    setActionLoading(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/leave-requests/${request.id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        }
      })

      const result = await response.json()

      if (!response.ok) {
        setError(result.error || 'Failed to approve request')
        return
      }

      setSuccess('Leave request approved successfully!')
      setShowApprovalDialog(false)
      setSelectedRequest(null)
      
      // Refresh the requests list
      fetchRequests()
    } catch (error) {
      console.error('Error approving request:', error)
      setError('An unexpected error occurred')
    } finally {
      setActionLoading(false)
    }
  }

  const handleReject = async (request: LeaveRequest) => {
    if (!rejectionReason.trim()) {
      setError('Please provide a rejection reason')
      return
    }

    setActionLoading(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/leave-requests/${request.id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          rejection_reason: rejectionReason.trim()
        })
      })

      const result = await response.json()

      if (!response.ok) {
        setError(result.error || 'Failed to reject request')
        return
      }

      setSuccess('Leave request rejected successfully!')
      setShowRejectionDialog(false)
      setSelectedRequest(null)
      setRejectionReason('')
      
      // Refresh the requests list
      fetchRequests()
    } catch (error) {
      console.error('Error rejecting request:', error)
      setError('An unexpected error occurred')
    } finally {
      setActionLoading(false)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return (
          <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200">
            <Clock className="w-3 h-3 mr-1" />
            Pending
          </Badge>
        )
      case 'approved':
        return (
          <Badge className="bg-green-100 text-green-800 border-green-200">
            <CheckCircle className="w-3 h-3 mr-1" />
            Approved
          </Badge>
        )
      case 'rejected':
        return (
          <Badge className="bg-red-100 text-red-800 border-red-200">
            <XCircle className="w-3 h-3 mr-1" />
            Rejected
          </Badge>
        )
      default:
        return <Badge>{status}</Badge>
    }
  }

  const getTypeBadge = (type: string) => {
    switch (type) {
      case 'paid':
        return <Badge className="bg-blue-100 text-blue-800 border-blue-200">Paid Leave</Badge>
      case 'unpaid':
        return <Badge className="bg-gray-100 text-gray-800 border-gray-200">Unpaid Leave</Badge>
      case 'sick':
        return <Badge className="bg-orange-100 text-orange-800 border-orange-200">Sick Leave</Badge>
      default:
        return <Badge>{type}</Badge>
    }
  }

  const exportToCSV = () => {
    const csvContent = [
      ['Employee', 'Email', 'Type', 'Start Date', 'End Date', 'Working Days', 'Status', 'Created At', 'Note', 'Rejection Reason'],
      ...filteredRequests.map(r => [
        r.profiles.full_name || '',
        r.profiles.email || '',
        r.type,
        r.start_date,
        r.end_date,
        calculateWorkingDays(parseISO(r.start_date), parseISO(r.end_date)),
        r.status,
        format(parseISO(r.created_at), 'yyyy-MM-dd'),
        r.note || '',
        r.rejection_reason || ''
      ])
    ].map(row => row.join(',')).join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `team-requests-${format(new Date(), 'yyyy-MM-dd')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const getTeamName = (teamId: string) => {
    const team = teams.find(t => t.id === teamId)
    return team?.name || 'Unknown Team'
  }

  // Check if user has permission to access this page
  if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'team_leader')) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <AlertCircle className="w-12 h-12 mx-auto text-red-500 mb-4" />
          <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
          <p className="text-gray-600">You don't have permission to view team requests.</p>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-6"></div>
          <div className="grid gap-4 md:grid-cols-4 mb-6">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-24 bg-gray-200 rounded"></div>
            ))}
          </div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    )
  }

  const selectedPendingCount = getSelectedRequests().filter(r => r.status === 'pending').length
  const selectedProcessedCount = getSelectedRequests().filter(r => r.status !== 'pending').length

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Team Leave Requests</h1>
          <p className="text-gray-600 mt-2">
            {currentUser.role === 'admin' 
              ? 'Manage all team leave requests across the organization' 
              : 'Manage leave requests for your team members'
            }
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={showArchived ? "default" : "outline"}
            onClick={() => setShowArchived(!showArchived)}
          >
            <Archive className="w-4 h-4 mr-2" />
            {showArchived ? 'Show Active' : 'Show Archived'}
          </Button>
          <Button
            variant="outline"
            onClick={exportToCSV}
            disabled={filteredRequests.length === 0}
          >
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Global Messages */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-start">
          <AlertCircle className="w-5 h-5 mt-0.5 mr-2 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}
      
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg flex items-start">
          <CheckCircle className="w-5 h-5 mt-0.5 mr-2 flex-shrink-0" />
          <span className="text-sm">{success}</span>
        </div>
      )}

      {/* Statistics Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">Total Requests</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">Pending Review</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">{stats.pending}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">Approved</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.approved}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">Rejected</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{stats.rejected}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center">
            <Filter className="w-5 h-5 mr-2" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Leave Type</Label>
              <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="paid">Paid Leave</SelectItem>
                <SelectItem value="unpaid">Unpaid Leave</SelectItem>
                <SelectItem value="sick">Sick Leave</SelectItem>
              </Select>
            </div>

            {/* Team filter only for admins */}
            {currentUser.role === 'admin' && (
              <div className="space-y-2">
                <Label htmlFor="team">Team</Label>
                <Select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
                  <SelectItem value="all">All Teams</SelectItem>
                  {visibleTeams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="search">Search</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="search"
                  type="text"
                  placeholder="Search employees..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="flex items-end">
              <Button 
                variant="outline" 
                onClick={() => {
                  setStatusFilter('all')
                  setTypeFilter('all')
                  setTeamFilter('all')
                  setSearchTerm('')
                }}
                className="w-full"
              >
                Clear Filters
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Actions Bar - Positioned right above Leave Requests */}
      {selectedRequestIds.size > 0 && !showArchived && (
        <Card className="bg-blue-50 border-blue-200">
          <CardContent className="flex items-center justify-between p-4">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-blue-600" />
              <span className="font-medium text-blue-900">
                {selectedRequestIds.size} request(s) selected
              </span>
            </div>
            <div className="flex gap-2">
              {selectedPendingCount > 0 && (
                <>
                  <Button
                    size="sm"
                    className="bg-green-600 hover:bg-green-700"
                    onClick={() => setShowBulkApprovalDialog(true)}
                  >
                    <UserCheck className="w-4 h-4 mr-2" />
                    Approve ({selectedPendingCount})
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setShowBulkRejectionDialog(true)}
                  >
                    <UserX className="w-4 h-4 mr-2" />
                    Reject ({selectedPendingCount})
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="outline"
                className={selectedProcessedCount > 0 ? "border-gray-300" : "border-gray-200 opacity-50"}
                onClick={() => setShowArchiveDialog(true)}
                disabled={selectedProcessedCount === 0}
                title={selectedProcessedCount === 0 ? "Only approved or rejected requests can be archived" : `Archive ${selectedProcessedCount} processed request(s)`}
              >
                <Archive className="w-4 h-4 mr-2" />
                Archive {selectedProcessedCount > 0 ? `(${selectedProcessedCount})` : `(0)`}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedRequestIds(new Set())}
              >
                Clear Selection
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Requests List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">
                {showArchived ? 'Archived Requests' : 'Leave Requests'} ({filteredRequests.length})
              </CardTitle>
              <CardDescription>
                {filteredRequests.length === 0 
                  ? 'No requests found matching your filters' 
                  : `Showing ${filteredRequests.length} of ${requests.length} total requests`}
              </CardDescription>
            </div>
            {filteredRequests.length > 0 && !showArchived && (
              <Checkbox
                checked={selectedRequestIds.size === filteredRequests.length}
                onCheckedChange={handleSelectAll}
                className="mr-2"
              />
            )}
          </div>
        </CardHeader>
        <CardContent>
          {filteredRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-500">
              <FileText className="w-12 h-12 mb-4 text-gray-300" />
              <p className="text-lg font-medium">No requests found</p>
              <p className="text-sm mt-1">Try adjusting your filters</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map((request) => (
                <div
                  key={request.id}
                  className={`border rounded-lg p-4 transition-colors ${
                    selectedRequestIds.has(request.id) ? 'bg-blue-50 border-blue-300' : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div className="flex items-start gap-3 flex-1">
                      {!showArchived && (
                        <Checkbox
                          checked={selectedRequestIds.has(request.id)}
                          onCheckedChange={(checked) => handleSelectRequest(request.id, checked as boolean)}
                          className="mt-1"
                        />
                      )}
                      <div className="flex-1 space-y-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <div className="font-semibold text-gray-900">
                            {request.profiles.full_name || request.profiles.email}
                          </div>
                          {currentUser.role === 'admin' && (
                            <Badge variant="outline" className="text-xs">
                              {getTeamName(request.profiles.team_id)}
                            </Badge>
                          )}
                          {getTypeBadge(request.type)}
                          {getStatusBadge(request.status)}
                          {request.metadata?.archived && (
                            <Badge className="bg-gray-100 text-gray-800 border-gray-200">
                              <Archive className="w-3 h-3 mr-1" />
                              Archived
                            </Badge>
                          )}
                          <span className="text-sm text-gray-500">
                            • {format(parseISO(request.created_at), 'MMM dd, yyyy')}
                          </span>
                        </div>
                        
                        <div className="grid gap-2 md:grid-cols-3 text-sm">
                          <div>
                            <span className="text-gray-600">Period:</span>
                            <p className="font-medium">
                              {format(parseISO(request.start_date), 'MMM dd')} - 
                              {format(parseISO(request.end_date), 'MMM dd, yyyy')}
                            </p>
                          </div>
                          
                          <div>
                            <span className="text-gray-600">Duration:</span>
                            <p className="font-medium flex items-center">
                              <Calendar className="w-4 h-4 mr-1" />
                              {calculateWorkingDays(parseISO(request.start_date), parseISO(request.end_date))} working days
                            </p>
                          </div>

                          {request.approver && (
                            <div>
                              <span className="text-gray-600">
                                {request.status === 'approved' ? 'Approved by:' : 'Processed by:'}
                              </span>
                              <p className="font-medium">{request.approver.full_name || request.approver.email}</p>
                            </div>
                          )}
                        </div>

                        {request.note && (
                          <div className="text-sm">
                            <span className="text-gray-600">Note:</span>
                            <p className="mt-1">{request.note}</p>
                          </div>
                        )}

                        {request.rejection_reason && (
                          <div className="text-sm bg-red-50 border border-red-200 rounded p-3">
                            <span className="text-red-700 font-medium">Rejection reason:</span>
                            <p className="text-red-600 mt-1">{request.rejection_reason}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2 ml-4">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedRequest(request)
                          setShowDetailsDialog(true)
                        }}
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      
                      {request.status === 'pending' && !showArchived && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-green-600 hover:bg-green-50"
                            onClick={() => {
                              setSelectedRequest(request)
                              setShowApprovalDialog(true)
                            }}
                          >
                            <UserCheck className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-red-600 hover:bg-red-50"
                            onClick={() => {
                              setSelectedRequest(request)
                              setShowRejectionDialog(true)
                            }}
                          >
                            <UserX className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                      
                      {(request.status === 'approved' || request.status === 'rejected') && !showArchived && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-gray-600 hover:bg-gray-50"
                          onClick={() => {
                            setSelectedRequestIds(new Set([request.id]))
                            setShowArchiveDialog(true)
                          }}
                        >
                          <Archive className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Details Dialog */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Leave Request Details</DialogTitle>
            <DialogDescription>Complete information about this leave request</DialogDescription>
          </DialogHeader>
          
          {selectedRequest && (
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-600">Employee</p>
                  <p className="font-medium">{selectedRequest.profiles.full_name || selectedRequest.profiles.email}</p>
                </div>
                <div>
                  <p className="text-gray-600">Email</p>
                  <p className="font-medium">{selectedRequest.profiles.email}</p>
                </div>
                <div>
                  <p className="text-gray-600">Team</p>
                  <p className="font-medium">{getTeamName(selectedRequest.profiles.team_id)}</p>
                </div>
                <div>
                  <p className="text-gray-600">Status</p>
                  <div className="mt-1">{getStatusBadge(selectedRequest.status)}</div>
                </div>
                <div>
                  <p className="text-gray-600">Type</p>
                  <div className="mt-1">{getTypeBadge(selectedRequest.type)}</div>
                </div>
                <div>
                  <p className="text-gray-600">Created</p>
                  <p className="font-medium">{format(parseISO(selectedRequest.created_at), 'PPp')}</p>
                </div>
                <div>
                  <p className="text-gray-600">Start Date</p>
                  <p className="font-medium">{format(parseISO(selectedRequest.start_date), 'PPP')}</p>
                </div>
                <div>
                  <p className="text-gray-600">End Date</p>
                  <p className="font-medium">{format(parseISO(selectedRequest.end_date), 'PPP')}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-gray-600">Working Days</p>
                  <p className="font-medium">
                    {calculateWorkingDays(parseISO(selectedRequest.start_date), parseISO(selectedRequest.end_date))} days
                  </p>
                </div>
              </div>
              
              {selectedRequest.note && (
                <div>
                  <p className="text-gray-600 text-sm mb-1">Employee Note</p>
                  <div className="bg-gray-50 rounded p-3 text-sm">{selectedRequest.note}</div>
                </div>
              )}
              
              {selectedRequest.approver && (
                <div>
                  <p className="text-gray-600 text-sm mb-1">
                    {selectedRequest.status === 'approved' ? 'Approved by' : 'Processed by'}
                  </p>
                  <div className="bg-gray-50 rounded p-3 text-sm">
                    <p className="font-medium">{selectedRequest.approver.full_name}</p>
                    <p className="text-gray-600">{selectedRequest.approver.email}</p>
                    {selectedRequest.approved_at && (
                      <p className="text-xs text-gray-500 mt-1">
                        {format(parseISO(selectedRequest.approved_at), 'PPp')}
                      </p>
                    )}
                  </div>
                </div>
              )}
              
              {selectedRequest.rejection_reason && (
                <div>
                  <p className="text-gray-600 text-sm mb-1">Rejection Reason</p>
                  <div className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-600">
                    {selectedRequest.rejection_reason}
                  </div>
                </div>
              )}
            </div>
          )}
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDetailsDialog(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approval Confirmation Dialog */}
      <Dialog open={showApprovalDialog} onOpenChange={setShowApprovalDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center text-green-600">
              <UserCheck className="w-5 h-5 mr-2" />
              Approve Leave Request
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to approve this leave request?
            </DialogDescription>
          </DialogHeader>
          
          {selectedRequest && (
            <div className="py-4">
              <div className="bg-gray-50 rounded p-4 space-y-2 text-sm">
                <p><span className="text-gray-600">Employee:</span> <span className="font-medium">{selectedRequest.profiles.full_name || selectedRequest.profiles.email}</span></p>
                <p><span className="text-gray-600">Type:</span> <span className="font-medium">{selectedRequest.type}</span></p>
                <p><span className="text-gray-600">Period:</span> <span className="font-medium">
                  {format(parseISO(selectedRequest.start_date), 'MMM dd')} - {format(parseISO(selectedRequest.end_date), 'MMM dd, yyyy')}
                </span></p>
                <p><span className="text-gray-600">Duration:</span> <span className="font-medium">
                  {calculateWorkingDays(parseISO(selectedRequest.start_date), parseISO(selectedRequest.end_date))} working days
                </span></p>
              </div>
            </div>
          )}
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowApprovalDialog(false)}
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button 
              onClick={() => selectedRequest && handleApprove(selectedRequest)}
              disabled={actionLoading}
              className="bg-green-600 hover:bg-green-700"
            >
              {actionLoading ? 'Approving...' : 'Approve Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rejection Dialog */}
      <Dialog open={showRejectionDialog} onOpenChange={setShowRejectionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center text-red-600">
              <UserX className="w-5 h-5 mr-2" />
              Reject Leave Request
            </DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this leave request.
            </DialogDescription>
          </DialogHeader>
          
          {selectedRequest && (
            <div className="space-y-4 py-4">
              <div className="bg-gray-50 rounded p-4 space-y-2 text-sm">
                <p><span className="text-gray-600">Employee:</span> <span className="font-medium">{selectedRequest.profiles.full_name || selectedRequest.profiles.email}</span></p>
                <p><span className="text-gray-600">Type:</span> <span className="font-medium">{selectedRequest.type}</span></p>
                <p><span className="text-gray-600">Period:</span> <span className="font-medium">
                  {format(parseISO(selectedRequest.start_date), 'MMM dd')} - {format(parseISO(selectedRequest.end_date), 'MMM dd, yyyy')}
                </span></p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="rejectionReason">Rejection Reason *</Label>
                <textarea
                  id="rejectionReason"
                  className="flex min-h-[100px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  placeholder="Please explain why this request is being rejected..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  required
                />
              </div>
            </div>
          )}
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setShowRejectionDialog(false)
                setRejectionReason('')
              }}
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button 
              onClick={() => selectedRequest && handleReject(selectedRequest)}
              disabled={actionLoading || !rejectionReason.trim()}
              variant="destructive"
            >
              {actionLoading ? 'Rejecting...' : 'Reject Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Approval Dialog */}
      <Dialog open={showBulkApprovalDialog} onOpenChange={setShowBulkApprovalDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center text-green-600">
              <UserCheck className="w-5 h-5 mr-2" />
              Bulk Approve Leave Requests
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to approve {selectedPendingCount} pending leave request(s)?
            </DialogDescription>
          </DialogHeader>
          
          <div className="py-4">
            <div className="bg-green-50 border border-green-200 rounded p-4">
              <p className="text-sm text-green-800">
                This action will approve all selected pending requests and send email notifications to the employees.
              </p>
            </div>
          </div>
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowBulkApprovalDialog(false)}
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button 
              onClick={() => handleBulkAction('approve')}
              disabled={actionLoading}
              className="bg-green-600 hover:bg-green-700"
            >
              {actionLoading ? 'Approving...' : `Approve ${selectedPendingCount} Request(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Rejection Dialog */}
      <Dialog open={showBulkRejectionDialog} onOpenChange={setShowBulkRejectionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center text-red-600">
              <UserX className="w-5 h-5 mr-2" />
              Bulk Reject Leave Requests
            </DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting {selectedPendingCount} pending leave request(s).
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="bg-red-50 border border-red-200 rounded p-4">
              <p className="text-sm text-red-800">
                This rejection reason will be applied to all selected pending requests.
              </p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="bulkRejectionReason">Rejection Reason *</Label>
              <textarea
                id="bulkRejectionReason"
                className="flex min-h-[100px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                placeholder="Please explain why these requests are being rejected..."
                value={bulkRejectionReason}
                onChange={(e) => setBulkRejectionReason(e.target.value)}
                required
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setShowBulkRejectionDialog(false)
                setBulkRejectionReason('')
              }}
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button 
              onClick={() => handleBulkAction('reject')}
              disabled={actionLoading || !bulkRejectionReason.trim()}
              variant="destructive"
            >
              {actionLoading ? 'Rejecting...' : `Reject ${selectedPendingCount} Request(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Archive Dialog */}
      <Dialog open={showArchiveDialog} onOpenChange={setShowArchiveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <Archive className="w-5 h-5 mr-2" />
              Archive Processed Requests
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to archive {selectedProcessedCount} processed request(s)?
            </DialogDescription>
          </DialogHeader>
          
          <div className="py-4">
            <div className="bg-gray-50 border border-gray-200 rounded p-4">
              <p className="text-sm text-gray-700">
                Archived requests will be hidden from the main view but can still be accessed through the "Show Archived" filter.
                Only approved and rejected requests can be archived.
              </p>
            </div>
          </div>
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowArchiveDialog(false)}
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button 
              onClick={() => handleBulkAction('archive')}
              disabled={actionLoading}
              className="bg-gray-600 hover:bg-gray-700"
            >
              {actionLoading ? 'Archiving...' : `Archive ${selectedProcessedCount} Request(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}