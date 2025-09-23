'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { format, parseISO, startOfMonth, endOfMonth, subMonths } from 'date-fns'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createClient } from '@/lib/supabase/client'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { calculateWorkingDays } from '@/lib/utils/working-days'
import { 
  CalendarDays, 
  Clock, 
  CheckCircle, 
  XCircle, 
  Filter,
  Download,
  Eye,
  Trash2,
  AlertCircle,
  FileText,
  Calendar,
  Search
} from 'lucide-react'

interface LeaveRequest {
  id: string
  type: 'paid' | 'unpaid' | 'sick'
  start_date: string
  end_date: string
  status: 'pending' | 'approved' | 'rejected'
  note: string
  rejection_reason?: string
  created_at: string
  approved_at?: string
  approver?: {
    full_name: string
    email: string
  }
}

interface LeaveStats {
  total: number
  pending: number
  approved: number
  rejected: number
}

export default function MyRequestsPage() {
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [filteredRequests, setFilteredRequests] = useState<LeaveRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<LeaveStats>({ total: 0, pending: 0, approved: 0, rejected: 0 })
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null)
  const [showDetailsDialog, setShowDetailsDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [requestToDelete, setRequestToDelete] = useState<LeaveRequest | null>(null)
  const [deleting, setDeleting] = useState(false)

  const router = useRouter()
  const supabase = createClient()
  const { getCurrentUser } = useAppCache()
  const user = getCurrentUser()

  useEffect(() => {
    if (user) {
      fetchRequests()
    }
  }, [user])

  useEffect(() => {
    filterRequests()
  }, [requests, statusFilter, typeFilter, startDate, endDate, searchTerm])

  const fetchRequests = async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('leave_requests')
        .select(`
          *,
          approver:profiles!leave_requests_approver_id_fkey(full_name, email)
        `)
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      if (data) {
        setRequests(data)
        
        // Calculate stats
        const stats: LeaveStats = {
          total: data.length,
          pending: data.filter(r => r.status === 'pending').length,
          approved: data.filter(r => r.status === 'approved').length,
          rejected: data.filter(r => r.status === 'rejected').length
        }
        setStats(stats)
      }
    } catch (error) {
      console.error('Error fetching requests:', error)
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

    // Date range filter
    if (startDate) {
      filtered = filtered.filter(r => r.start_date >= startDate)
    }
    if (endDate) {
      filtered = filtered.filter(r => r.end_date <= endDate)
    }

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(r => 
        r.note?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.rejection_reason?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    setFilteredRequests(filtered)
  }

  const handleDelete = async () => {
    if (!requestToDelete || requestToDelete.status !== 'pending') return
    
    setDeleting(true)
    try {
      const { error } = await supabase
        .from('leave_requests')
        .delete()
        .eq('id', requestToDelete.id)
        .eq('user_id', user?.id)

      if (error) throw error

      // Remove from local state
      setRequests(prev => prev.filter(r => r.id !== requestToDelete.id))
      setShowDeleteDialog(false)
      setRequestToDelete(null)
    } catch (error) {
      console.error('Error deleting request:', error)
    } finally {
      setDeleting(false)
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
      ['Type', 'Start Date', 'End Date', 'Working Days', 'Status', 'Created At', 'Note', 'Rejection Reason'],
      ...filteredRequests.map(r => [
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
    a.download = `leave-requests-${format(new Date(), 'yyyy-MM-dd')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const setQuickDateRange = (range: string) => {
    const today = new Date()
    
    switch (range) {
      case 'this-month':
        setStartDate(format(startOfMonth(today), 'yyyy-MM-dd'))
        setEndDate(format(endOfMonth(today), 'yyyy-MM-dd'))
        break
      case 'last-month':
        const lastMonth = subMonths(today, 1)
        setStartDate(format(startOfMonth(lastMonth), 'yyyy-MM-dd'))
        setEndDate(format(endOfMonth(lastMonth), 'yyyy-MM-dd'))
        break
      case 'last-3-months':
        setStartDate(format(subMonths(today, 3), 'yyyy-MM-dd'))
        setEndDate(format(today, 'yyyy-MM-dd'))
        break
      case 'all':
        setStartDate('')
        setEndDate('')
        break
    }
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

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Leave Requests</h1>
          <p className="text-gray-600 mt-2">View and manage all your leave requests</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={exportToCSV}
            disabled={filteredRequests.length === 0}
          >
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
          <Button onClick={() => router.push('/leave-request')}>
            <CalendarDays className="w-4 h-4 mr-2" />
            New Request
          </Button>
        </div>
      </div>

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
            <CardTitle className="text-sm font-medium text-gray-600">Pending</CardTitle>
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

            <div className="space-y-2">
              <Label htmlFor="start_date">From Date</Label>
              <Input
                id="start_date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="end_date">To Date</Label>
              <Input
                id="end_date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="search">Search</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  id="search"
                  type="text"
                  placeholder="Search notes..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          </div>

          <div className="flex gap-2 mt-4">
            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('this-month')}>
              This Month
            </Button>
            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('last-month')}>
              Last Month
            </Button>
            <Button variant="outline" size="sm" onClick={() => setQuickDateRange('last-3-months')}>
              Last 3 Months
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => {
                setStatusFilter('all')
                setTypeFilter('all')
                setStartDate('')
                setEndDate('')
                setSearchTerm('')
              }}
            >
              Clear Filters
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Requests List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Leave Requests ({filteredRequests.length})</CardTitle>
          <CardDescription>
            {filteredRequests.length === 0 
              ? 'No requests found matching your filters' 
              : `Showing ${filteredRequests.length} of ${requests.length} total requests`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-gray-500">
              <FileText className="w-12 h-12 mb-4 text-gray-300" />
              <p className="text-lg font-medium">No requests found</p>
              <p className="text-sm mt-1">Try adjusting your filters or create a new request</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map((request) => (
                <div
                  key={request.id}
                  className="border rounded-lg p-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-2">
                        {getTypeBadge(request.type)}
                        {getStatusBadge(request.status)}
                        <span className="text-sm text-gray-500">
                          • {format(parseISO(request.created_at), 'MMM dd, yyyy')}
                        </span>
                      </div>
                      
                      <div className="grid gap-2 md:grid-cols-3 text-sm">
                        <div>
                          <span className="text-gray-600">Period:</span>
                          <p className="font-medium">
                            {format(parseISO(request.start_date), 'MMM dd, yyyy')} - 
                            {format(parseISO(request.end_date), 'MMM dd, yyyy')}
                          </p>
                        </div>
                        
                        <div>
                          <span className="text-gray-600">Duration:</span>
                          <p className="font-medium flex items-center">
                            <CalendarDays className="w-4 h-4 mr-1" />
                            {calculateWorkingDays(parseISO(request.start_date), parseISO(request.end_date))} working days
                          </p>
                        </div>

                        {request.approver && (
                          <div>
                            <span className="text-gray-600">
                              {request.status === 'approved' ? 'Approved by:' : 'Rejected by:'}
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
                      {request.status === 'pending' && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-600 hover:bg-red-50"
                          onClick={() => {
                            setRequestToDelete(request)
                            setShowDeleteDialog(true)
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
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
                  <p className="text-gray-600">Request ID</p>
                  <p className="font-mono text-xs">{selectedRequest.id}</p>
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
                <div>
                  <p className="text-gray-600">Working Days</p>
                  <p className="font-medium">
                    {calculateWorkingDays(parseISO(selectedRequest.start_date), parseISO(selectedRequest.end_date))} days
                  </p>
                </div>
                {selectedRequest.approved_at && (
                  <div>
                    <p className="text-gray-600">Processed On</p>
                    <p className="font-medium">{format(parseISO(selectedRequest.approved_at), 'PPP')}</p>
                  </div>
                )}
              </div>
              
              {selectedRequest.note && (
                <div>
                  <p className="text-gray-600 text-sm mb-1">Note</p>
                  <div className="bg-gray-50 rounded p-3 text-sm">{selectedRequest.note}</div>
                </div>
              )}
              
              {selectedRequest.approver && (
                <div>
                  <p className="text-gray-600 text-sm mb-1">
                    {selectedRequest.status === 'approved' ? 'Approved by' : 'Rejected by'}
                  </p>
                  <div className="bg-gray-50 rounded p-3 text-sm">
                    <p className="font-medium">{selectedRequest.approver.full_name}</p>
                    <p className="text-gray-600">{selectedRequest.approver.email}</p>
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

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center text-red-600">
              <AlertCircle className="w-5 h-5 mr-2" />
              Delete Leave Request
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this leave request? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          
          {requestToDelete && (
            <div className="py-4">
              <div className="bg-gray-50 rounded p-4 space-y-2 text-sm">
                <p><span className="text-gray-600">Type:</span> <span className="font-medium">{requestToDelete.type}</span></p>
                <p><span className="text-gray-600">Period:</span> <span className="font-medium">
                  {format(parseISO(requestToDelete.start_date), 'MMM dd')} - {format(parseISO(requestToDelete.end_date), 'MMM dd, yyyy')}
                </span></p>
                <p><span className="text-gray-600">Duration:</span> <span className="font-medium">
                  {calculateWorkingDays(parseISO(requestToDelete.start_date), parseISO(requestToDelete.end_date))} working days
                </span></p>
              </div>
            </div>
          )}
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setShowDeleteDialog(false)
                setRequestToDelete(null)
              }}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button 
              variant="destructive" 
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}