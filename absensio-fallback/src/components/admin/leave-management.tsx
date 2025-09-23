'use client'

import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { DateRange } from 'react-day-picker'
import {
  Search,
  CheckCircle,
  XCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Trash2
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getAvatarUrl } from '@/lib/utils'
import Link from 'next/link'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { type LeaveRequest, type UserRole } from '@/lib/types'
import { LeaveBalanceTooltip } from '@/components/ui/leave-balance-tooltip'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

interface LeaveManagementProps {
  initialRequests?: LeaveRequest[]
  userRole?: UserRole
  enableExport?: boolean
  teamId?: string
}

type SortOption = 'newest' | 'oldest' | 'startDate' | 'endDate' | 'workingDays' | 'employeeName'

const statusIcons = {
  pending: <Clock className="h-4 w-4 text-yellow-600" />,
  approved: <CheckCircle className="h-4 w-4 text-green-600" />,
  rejected: <XCircle className="h-4 w-4 text-red-600" />,
}

const statusColors = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  approved: 'bg-green-100 text-green-800 border-green-300',
  rejected: 'bg-red-100 text-red-800 border-red-300',
}

const leaveTypeColors = {
  paid: 'bg-blue-100 text-blue-800',
  unpaid: 'bg-gray-100 text-gray-800',
  sick: 'bg-red-100 text-red-800',
  maternity: 'bg-purple-100 text-purple-800',
  paternity: 'bg-indigo-100 text-indigo-800',
  emergency: 'bg-orange-100 text-orange-800',
}

export function LeaveManagement({ initialRequests = [], userRole = 'admin', enableExport = false, teamId }: LeaveManagementProps) {
  const [requests, setRequests] = useState<LeaveRequest[]>(initialRequests)
  const [filteredRequests, setFilteredRequests] = useState<LeaveRequest[]>(initialRequests)
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isBulkRejectDialogOpen, setIsBulkRejectDialogOpen] = useState(false)
  const [bulkRejectionReason, setBulkRejectionReason] = useState('')
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [deleteType, setDeleteType] = useState<'single' | 'bulk'>('single')
  const [requestToDelete, setRequestToDelete] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRequests, setSelectedRequests] = useState<string[]>([])
  const [sortOption, setSortOption] = useState<SortOption>('oldest')
  const [dateRange, setDateRange] = useState<DateRange | undefined>()

  const supabase = createClient()
  const itemsPerPage = 10

  useEffect(() => {
    fetchRequests()
  }, [])

  useEffect(() => {
    filterAndSortRequests()
  }, [requests, searchTerm, statusFilter, typeFilter, sortOption, dateRange])

  const fetchRequests = async () => {
    setIsLoading(true)
    try {
      // For team leaders, filter requests by getting user IDs from their team first
      if ((userRole === 'team_lead' || userRole === 'team_leader') && teamId) {
        // First, get all user IDs from the team leader's team
        const { data: teamMembers, error: teamError } = await supabase
          .from('profiles')
          .select('id')
          .eq('team_id', teamId)

        if (teamError) {
          console.error('Error fetching team members:', teamError)
          toast.error('Failed to load team members')
          return
        }

        const teamMemberIds = teamMembers?.map(member => member.id) || []

        if (teamMemberIds.length === 0) {
          setRequests([])
          return
        }

        // Then, get leave requests for those team members
        const { data, error } = await supabase
          .from('leave_requests')
          .select(`
            *,
            user:profiles!leave_requests_user_id_fkey(
              id,
              full_name,
              email,
              team_id,
              role,
              avatar_url
            ),
            approver:profiles!leave_requests_approver_id_fkey(
              id,
              full_name,
              email,
              avatar_url
            )
          `)
          .in('user_id', teamMemberIds)
          .order('created_at', { ascending: true })

        if (error) throw error
        setRequests(data || [])
      } else {
        // For admins, get all requests
        const { data, error } = await supabase
          .from('leave_requests')
          .select(`
            *,
            user:profiles!leave_requests_user_id_fkey(
              id,
              full_name,
              email,
              team_id,
              role,
              avatar_url
            ),
            approver:profiles!leave_requests_approver_id_fkey(
              id,
              full_name,
              email,
              avatar_url
            )
          `)
          .order('created_at', { ascending: true })

        if (error) throw error
        setRequests(data || [])
      }
    } catch (error) {
      console.error('Error fetching requests:', error)
      toast.error('Failed to load leave requests')
    } finally {
      setIsLoading(false)
    }
  }

  const filterAndSortRequests = () => {
    let filtered = [...requests]

    // Apply text search
    if (searchTerm) {
      filtered = filtered.filter(
        (req) =>
          req.user?.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          req.user?.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          req.note?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    // Apply status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter((req) => req.status === statusFilter)
    }

    // Apply type filter
    if (typeFilter !== 'all') {
      filtered = filtered.filter((req) => req.type === typeFilter)
    }

    // Apply date range filter
    if (dateRange?.from) {
      const startDate = new Date(dateRange.from)
      const endDate = dateRange.to ? new Date(dateRange.to) : new Date(dateRange.from)

      filtered = filtered.filter((req) => {
        const reqStartDate = new Date(req.start_date)
        const reqEndDate = new Date(req.end_date)
        // Check if the request overlaps with the selected date range
        return reqStartDate <= endDate && reqEndDate >= startDate
      })
    }

    // Apply sorting - always prioritize pending requests first
    filtered.sort((a, b) => {
      // First, prioritize by status (pending comes first)
      if (a.status === 'pending' && b.status !== 'pending') return -1
      if (a.status !== 'pending' && b.status === 'pending') return 1

      // If both have same status priority, apply the selected sort
      switch (sortOption) {
        case 'newest':
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        case 'oldest':
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        case 'startDate':
          return new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
        case 'endDate':
          return new Date(a.end_date).getTime() - new Date(b.end_date).getTime()
        case 'workingDays':
          return b.working_days - a.working_days
        case 'employeeName':
          return (a.user?.full_name || '').localeCompare(b.user?.full_name || '')
        default:
          return 0
      }
    })

    setFilteredRequests(filtered)
    setCurrentPage(1)
  }

  const exportToExcel = () => {
    // Create workbook
    const wb = XLSX.utils.book_new()

    // Prepare main data
    const exportData = filteredRequests.map(req => ({
      'Employee Name': req.user?.full_name || 'N/A',
      'Email': req.user?.email || 'N/A',
      'Role': req.user?.role?.replace('_', ' ').toUpperCase() || 'N/A',
      'Leave Type': req.type.charAt(0).toUpperCase() + req.type.slice(1),
      'Status': req.status.charAt(0).toUpperCase() + req.status.slice(1),
      'Start Date': format(new Date(req.start_date), 'yyyy-MM-dd'),
      'End Date': format(new Date(req.end_date), 'yyyy-MM-dd'),
      'Working Days': req.working_days,
      'Note': req.note || '-',
      'Submitted On': format(new Date(req.created_at), 'yyyy-MM-dd HH:mm'),
      'Approved/Rejected By': req.approver?.full_name || 'Pending',
      'Decision Date': req.approved_at ? format(new Date(req.approved_at), 'yyyy-MM-dd HH:mm') : 'Pending',
      'Rejection Reason': req.rejection_reason || '-'
    }))

    // Create main sheet with data
    const ws = XLSX.utils.json_to_sheet(exportData)

    // Set column widths for better readability
    const colWidths = [
      { wch: 20 }, // Employee Name
      { wch: 25 }, // Email
      { wch: 15 }, // Role
      { wch: 12 }, // Leave Type
      { wch: 10 }, // Status
      { wch: 12 }, // Start Date
      { wch: 12 }, // End Date
      { wch: 12 }, // Working Days
      { wch: 30 }, // Note
      { wch: 18 }, // Submitted On
      { wch: 20 }, // Approved/Rejected By
      { wch: 18 }, // Decision Date
      { wch: 30 }, // Rejection Reason
    ]
    ws['!cols'] = colWidths

    // Add header styling (Note: xlsx doesn't support full styling in browser, but we can add cell formatting)
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')

    // Style header row (first row)
    for (let col = range.s.c; col <= range.e.c; col++) {
      const cellAddress = XLSX.utils.encode_cell({ r: 0, c: col })
      if (ws[cellAddress]) {
        ws[cellAddress].s = {
          font: { bold: true },
          fill: { fgColor: { rgb: "4472C4" } },
          alignment: { horizontal: "center", vertical: "center" }
        }
      }
    }

    XLSX.utils.book_append_sheet(wb, ws, 'Leave Requests')

    // Create summary sheet
    const summaryData = [
      ['LEAVE REQUESTS REPORT'],
      [],
      ['Report Information'],
      ['Generated Date:', format(new Date(), 'yyyy-MM-dd HH:mm')],
      ['Generated By:', userRole.replace('_', ' ').toUpperCase()],
      [],
      ['Summary Statistics'],
      ['Total Records:', filteredRequests.length],
      ['Pending Requests:', filteredRequests.filter(r => r.status === 'pending').length],
      ['Approved Requests:', filteredRequests.filter(r => r.status === 'approved').length],
      ['Rejected Requests:', filteredRequests.filter(r => r.status === 'rejected').length],
      [],
      ['Applied Filters'],
    ]

    if (statusFilter !== 'all') summaryData.push(['Status Filter:', statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)])
    if (typeFilter !== 'all') summaryData.push(['Leave Type Filter:', typeFilter.charAt(0).toUpperCase() + typeFilter.slice(1)])
    if (dateRange?.from) summaryData.push(['Date Range From:', format(dateRange.from, 'yyyy-MM-dd')])
    if (dateRange?.to) summaryData.push(['Date Range To:', format(dateRange.to, 'yyyy-MM-dd')])
    if (searchTerm) summaryData.push(['Search Term:', searchTerm])
    summaryData.push(['Sort Order:', sortOption])

    // Add leave type breakdown
    summaryData.push([])
    summaryData.push(['Leave Type Breakdown'])
    const leaveTypes = ['paid', 'unpaid', 'sick', 'maternity', 'paternity', 'emergency']
    leaveTypes.forEach(type => {
      const count = filteredRequests.filter(r => r.type === type).length
      if (count > 0) {
        summaryData.push([`${type.charAt(0).toUpperCase() + type.slice(1)} Leave:`, count])
      }
    })

    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData)

    // Set column widths for summary sheet
    summarySheet['!cols'] = [
      { wch: 25 },
      { wch: 30 }
    ]

    // Merge cells for title
    summarySheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } } // Merge title row
    ]

    XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary')

    // Export the file
    XLSX.writeFile(wb, `leave_requests_${format(new Date(), 'yyyyMMdd_HHmmss')}.xlsx`)
    toast.success('Excel file downloaded successfully')
  }

  const exportToPDF = () => {
    const doc = new jsPDF('landscape')

    // Add title
    doc.setFontSize(18)
    doc.text('Leave Requests Report', 14, 22)

    // Add generation info
    doc.setFontSize(10)
    doc.text(`Generated on: ${format(new Date(), 'yyyy-MM-dd HH:mm')}`, 14, 32)
    doc.text(`Total Records: ${filteredRequests.length}`, 14, 38)

    // Add filters info
    let filterText = 'Filters: '
    if (statusFilter !== 'all') filterText += `Status: ${statusFilter}, `
    if (typeFilter !== 'all') filterText += `Type: ${typeFilter}, `
    if (dateRange?.from) filterText += `From: ${format(dateRange.from, 'yyyy-MM-dd')}, `
    if (dateRange?.to) filterText += `To: ${format(dateRange.to, 'yyyy-MM-dd')}, `
    if (searchTerm) filterText += `Search: "${searchTerm}", `
    filterText += `Sort: ${sortOption}`
    doc.text(filterText, 14, 44)

    // Prepare table data
    const tableData = filteredRequests.map(req => [
      req.user?.full_name || 'N/A',
      req.user?.email || 'N/A',
      req.type,
      req.status,
      format(new Date(req.start_date), 'MM/dd/yyyy'),
      format(new Date(req.end_date), 'MM/dd/yyyy'),
      req.working_days.toString(),
      req.note || '',
      format(new Date(req.created_at), 'MM/dd/yyyy'),
      req.approver?.full_name || 'Pending'
    ])

    // Add table using autoTable
    autoTable(doc, {
      head: [['Employee', 'Email', 'Type', 'Status', 'Start', 'End', 'Days', 'Note', 'Submitted', 'Approver']],
      body: tableData,
      startY: 50,
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [66, 139, 202] },
      alternateRowStyles: { fillColor: [240, 240, 240] },
    })

    doc.save(`leave_requests_${format(new Date(), 'yyyyMMdd_HHmmss')}.pdf`)
    toast.success('PDF file downloaded successfully')
  }

  const handleApprove = async (requestId: string) => {
    setIsLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()

      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'approved',
          approver_id: user?.id,
          approved_at: new Date().toISOString(),
        })
        .eq('id', requestId)

      if (error) throw error

      toast.success('Leave request approved successfully')
      await fetchRequests()
      setSelectedRequests(selectedRequests.filter(id => id !== requestId))
    } catch (error) {
      console.error('Error approving request:', error)
      toast.error('Failed to approve request')
    } finally {
      setIsLoading(false)
    }
  }

  const handleReject = async () => {
    if (!selectedRequest || !rejectionReason.trim()) {
      toast.error('Please provide a rejection reason')
      return
    }

    setIsLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()

      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'rejected',
          rejection_reason: rejectionReason,
          approver_id: user?.id,
          approved_at: new Date().toISOString(),
        })
        .eq('id', selectedRequest.id)

      if (error) throw error

      toast.success('Leave request rejected')
      setIsDialogOpen(false)
      setSelectedRequest(null)
      setRejectionReason('')
      await fetchRequests()
    } catch (error) {
      console.error('Error rejecting request:', error)
      toast.error('Failed to reject request')
    } finally {
      setIsLoading(false)
    }
  }

  const handleBulkApprove = async () => {
    // Filter only pending requests from selected
    const pendingRequestIds = selectedRequests.filter(id =>
      requests.find(r => r.id === id)?.status === 'pending'
    )

    if (pendingRequestIds.length === 0) {
      toast.error('Please select pending requests to approve')
      return
    }

    setIsLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()

      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'approved',
          approver_id: user?.id,
          approved_at: new Date().toISOString(),
        })
        .in('id', pendingRequestIds)
        .eq('status', 'pending')

      if (error) throw error

      toast.success(`${pendingRequestIds.length} requests approved successfully`)
      setSelectedRequests([])
      await fetchRequests()
    } catch (error) {
      console.error('Error in bulk approval:', error)
      toast.error('Failed to approve selected requests')
    } finally {
      setIsLoading(false)
    }
  }

  const handleBulkReject = async () => {
    // Filter only pending requests from selected
    const pendingRequestIds = selectedRequests.filter(id =>
      requests.find(r => r.id === id)?.status === 'pending'
    )

    if (pendingRequestIds.length === 0) {
      toast.error('Please select pending requests to reject')
      return
    }

    if (!bulkRejectionReason.trim()) {
      toast.error('Please provide a rejection reason')
      return
    }

    setIsLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()

      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'rejected',
          rejection_reason: bulkRejectionReason,
          approver_id: user?.id,
          approved_at: new Date().toISOString(),
        })
        .in('id', pendingRequestIds)
        .eq('status', 'pending')

      if (error) throw error

      toast.success(`${pendingRequestIds.length} requests rejected`)
      setIsBulkRejectDialogOpen(false)
      setBulkRejectionReason('')
      setSelectedRequests([])
      await fetchRequests()
    } catch (error) {
      console.error('Error in bulk rejection:', error)
      toast.error('Failed to reject selected requests')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteRequest = async () => {
    if (!requestToDelete && selectedRequests.length === 0) {
      toast.error('No request selected for deletion')
      return
    }

    setIsLoading(true)
    try {
      if (deleteType === 'single' && requestToDelete) {
        // Single delete
        const { error } = await supabase
          .from('leave_requests')
          .delete()
          .eq('id', requestToDelete)

        if (error) throw error

        toast.success('Leave request deleted successfully')
        setRequestToDelete(null)
      } else if (deleteType === 'bulk' && selectedRequests.length > 0) {
        // Bulk delete
        const { error } = await supabase
          .from('leave_requests')
          .delete()
          .in('id', selectedRequests)

        if (error) throw error

        toast.success(`${selectedRequests.length} requests deleted successfully`)
        setSelectedRequests([])
      }

      setIsDeleteDialogOpen(false)
      await fetchRequests()
    } catch (error) {
      console.error('Error deleting request(s):', error)
      toast.error('Failed to delete request(s)')
    } finally {
      setIsLoading(false)
    }
  }

  const openDeleteDialog = (type: 'single' | 'bulk', requestId?: string) => {
    setDeleteType(type)
    if (requestId) {
      setRequestToDelete(requestId)
    }
    setIsDeleteDialogOpen(true)
  }

  const toggleRequestSelection = (requestId: string) => {
    setSelectedRequests(prev =>
      prev.includes(requestId)
        ? prev.filter(id => id !== requestId)
        : [...prev, requestId]
    )
  }

  const selectAllRequests = () => {
    const pageIds = paginatedRequests.map(r => r.id)

    // Check if all are already selected
    const allSelected = pageIds.every(id => selectedRequests.includes(id))

    if (allSelected) {
      // Deselect all from current page
      setSelectedRequests(prev => prev.filter(id => !pageIds.includes(id)))
    } else {
      // Select all from current page
      setSelectedRequests(prev => [...new Set([...prev, ...pageIds])])
    }
  }

  // Helper function to get count of selected pending requests
  const getSelectedPendingCount = () => {
    return selectedRequests.filter(id =>
      requests.find(r => r.id === id)?.status === 'pending'
    ).length
  }

  const clearFilters = () => {
    setSearchTerm('')
    setStatusFilter('all')
    setTypeFilter('all')
    setDateRange(undefined)
    setSortOption('oldest')
  }

  // Pagination
  const totalPages = Math.ceil(filteredRequests.length / itemsPerPage)
  const paginatedRequests = filteredRequests.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  // Stats
  const stats = {
    total: requests.length,
    pending: requests.filter(r => r.status === 'pending').length,
    approved: requests.filter(r => r.status === 'approved').length,
    rejected: requests.filter(r => r.status === 'rejected').length,
  }

  // Generate filter summary
  const getFilterSummary = () => {
    const filters = []
    if (statusFilter !== 'all') filters.push(`Status: ${statusFilter}`)
    if (typeFilter !== 'all') filters.push(`Type: ${typeFilter}`)
    if (dateRange?.from) filters.push(`From: ${format(dateRange.from, 'MMM dd, yyyy')}`)
    if (dateRange?.to) filters.push(`To: ${format(dateRange.to, 'MMM dd, yyyy')}`)
    if (searchTerm) filters.push(`Search: "${searchTerm}"`)

    if (filters.length === 0) return null

    return `Showing ${filteredRequests.length} of ${requests.length} results with filters: ${filters.join(', ')}`
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Requests</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-yellow-600">Pending</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">{stats.pending}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-green-600">Approved</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.approved}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-red-600">Rejected</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{stats.rejected}</div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle>Leave Request Management</CardTitle>
              <CardDescription>Review and manage all employee leave requests</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {enableExport && (
                <>
                  <Button
                    onClick={exportToExcel}
                    size="sm"
                    className="gap-2 bg-black text-white hover:bg-gray-800"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Export Excel
                  </Button>
                  <Button
                    onClick={exportToPDF}
                    size="sm"
                    className="gap-2 bg-black text-white hover:bg-gray-800"
                  >
                    <FileText className="h-4 w-4" />
                    Export PDF
                  </Button>
                </>
              )}
              {selectedRequests.length > 0 && (
                <div className="flex gap-2 items-center">
                  {getSelectedPendingCount() > 0 && (
                    <>
                      <Button
                        onClick={handleBulkApprove}
                        disabled={isLoading}
                        size="sm"
                        className="bg-green-600 hover:bg-green-700"
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Approve {getSelectedPendingCount()} Pending
                      </Button>
                      <Button
                        onClick={() => setIsBulkRejectDialogOpen(true)}
                        disabled={isLoading}
                        size="sm"
                        variant="outline"
                        className="border-red-300 text-red-600 hover:bg-red-50"
                      >
                        <XCircle className="h-4 w-4 mr-2" />
                        Reject {getSelectedPendingCount()} Pending
                      </Button>
                    </>
                  )}
                  {/* Only show delete functionality for admins and accountants */}
                  {(userRole === 'admin' || userRole === 'accountant') && (
                    <Button
                      onClick={() => openDeleteDialog('bulk')}
                      disabled={isLoading}
                      size="sm"
                      variant="destructive"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete All {selectedRequests.length} Selected
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters Section */}
          <div className="space-y-4 mb-6">
            {/* Search Bar */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="Search by name, email, or note..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 w-full"
              />
            </div>

            {/* Filter Controls Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Status Filter */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-muted-foreground">Status</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Type Filter */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-muted-foreground">Leave Type</Label>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Filter by type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="unpaid">Unpaid</SelectItem>
                    <SelectItem value="sick">Sick</SelectItem>
                    <SelectItem value="maternity">Maternity</SelectItem>
                    <SelectItem value="paternity">Paternity</SelectItem>
                    <SelectItem value="emergency">Emergency</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Sort Options */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-muted-foreground">Sort By</Label>
                <Select value={sortOption} onValueChange={(value) => setSortOption(value as SortOption)}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest First</SelectItem>
                    <SelectItem value="oldest">Oldest First</SelectItem>
                    <SelectItem value="startDate">Start Date</SelectItem>
                    <SelectItem value="endDate">End Date</SelectItem>
                    <SelectItem value="workingDays">Working Days</SelectItem>
                    <SelectItem value="employeeName">Employee Name</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Clear Filters Button */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-muted-foreground opacity-0">Action</Label>
                <Button
                  variant="outline"
                  onClick={clearFilters}
                  className="w-full"
                >
                  <XCircle className="h-4 w-4 mr-2" />
                  Clear Filters
                </Button>
              </div>
            </div>

            {/* Date Range Filters */}
            <div className="border rounded-lg p-4 bg-muted/30">
              <div className="space-y-2">
                <Label className="text-xs font-medium text-muted-foreground">Date Range Filter</Label>
                <DateRangePicker
                  date={dateRange}
                  onDateChange={setDateRange}
                  placeholder="Select date range..."
                  presets={[
                    {
                      label: 'Last 7 days',
                      value: () => ({
                        from: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                        to: new Date()
                      })
                    },
                    {
                      label: 'Last 30 days',
                      value: () => ({
                        from: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                        to: new Date()
                      })
                    },
                    {
                      label: 'Last 3 months',
                      value: () => ({
                        from: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
                        to: new Date()
                      })
                    },
                    {
                      label: 'This year',
                      value: () => ({
                        from: new Date(new Date().getFullYear(), 0, 1),
                        to: new Date()
                      })
                    }
                  ]}
                />
              </div>
            </div>
          </div>

          {/* Filter Summary */}
          {getFilterSummary() && (
            <div className="mb-4 p-3 bg-muted/50 rounded-lg text-sm text-muted-foreground">
              {getFilterSummary()}
            </div>
          )}

          {/* Table */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[50px]">
                    <input
                      type="checkbox"
                      checked={
                        paginatedRequests.length > 0 &&
                        paginatedRequests.every(r => selectedRequests.includes(r.id))
                      }
                      onChange={selectAllRequests}
                      className="rounded border-gray-300"
                      title="Select all requests on this page"
                    />
                  </TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Days</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedRequests.map((request) => (
                  <LeaveBalanceTooltip key={request.id} request={request}>
                    <TableRow className="cursor-pointer hover:bg-muted/50 transition-colors">
                      <TableCell>
                      <input
                        type="checkbox"
                        checked={selectedRequests.includes(request.id)}
                        onChange={() => toggleRequestSelection(request.id)}
                        className="rounded border-gray-300"
                      />
                    </TableCell>
                    <TableCell>
                      {request.user?.id ? (
                        <Link
                          href={`/dashboard/profile/${request.user.id}`}
                          className="flex items-center gap-3 hover:text-primary transition-colors"
                        >
                          <Avatar className="h-10 w-10">
                            <AvatarImage
                              src={getAvatarUrl(request.user.avatar_url, request.user.email)}
                              alt={request.user.full_name}
                            />
                            <AvatarFallback className="text-sm bg-gradient-to-br from-indigo-400 to-indigo-600 text-white">
                              {request.user.full_name?.charAt(0).toUpperCase() || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium">{request.user.full_name}</div>
                            <div className="text-sm text-muted-foreground">{request.user.email}</div>
                            {request.user.role && (
                              <Badge variant="outline" className="text-xs mt-1">
                                {request.user.role.replace('_', ' ')}
                              </Badge>
                            )}
                          </div>
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10">
                            <AvatarFallback className="text-sm bg-gradient-to-br from-gray-400 to-gray-600 text-white">
                              U
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium">{request.user?.full_name || 'Unknown'}</div>
                            <div className="text-sm text-muted-foreground">{request.user?.email || 'No email'}</div>
                            {request.user?.role && (
                              <Badge variant="outline" className="text-xs mt-1">
                                {request.user.role.replace('_', ' ')}
                              </Badge>
                            )}
                          </div>
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge className={leaveTypeColors[request.type as keyof typeof leaveTypeColors]}>
                        {request.type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        {format(new Date(request.start_date), 'MMM dd, yyyy')}
                        <span className="text-muted-foreground mx-1">to</span>
                        {format(new Date(request.end_date), 'MMM dd, yyyy')}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{request.working_days}</span>
                    </TableCell>
                    <TableCell>
                      <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${statusColors[request.status as keyof typeof statusColors]}`}>
                        {statusIcons[request.status as keyof typeof statusIcons]}
                        {request.status}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm">{format(new Date(request.created_at), 'MMM dd, yyyy')}</span>
                        <span className="text-xs text-muted-foreground">{format(new Date(request.created_at), 'h:mm a')}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {request.status === 'pending' ? (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-green-600 hover:text-green-700 hover:bg-green-50"
                              onClick={() => handleApprove(request.id)}
                              disabled={isLoading}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={() => {
                                setSelectedRequest(request)
                                setIsDialogOpen(true)
                              }}
                              disabled={isLoading}
                            >
                              Reject
                            </Button>
                          </>
                        ) : (
                          <div className="text-sm text-muted-foreground mr-2">
                            <div>{request.status === 'approved' ? 'Approved' : 'Rejected'}</div>
                            {request.approved_at && (
                              <div className="text-xs">
                                {format(new Date(request.approved_at), 'MMM dd, h:mm a')}
                              </div>
                            )}
                            {request.approver && (
                              <div className="text-xs">
                                by{' '}
                                <Link
                                  href={`/dashboard/profile/${request.approver.id}`}
                                  className="hover:text-primary transition-colors underline"
                                >
                                  {request.approver.full_name}
                                </Link>
                              </div>
                            )}
                          </div>
                        )}
                        {/* Only show delete button for admins and accountants */}
                        {(userRole === 'admin' || userRole === 'accountant') && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            onClick={() => openDeleteDialog('single', request.id)}
                            disabled={isLoading}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    </TableRow>
                  </LeaveBalanceTooltip>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <div className="text-sm text-muted-foreground">
                Showing {(currentPage - 1) * itemsPerPage + 1} to{' '}
                {Math.min(currentPage * itemsPerPage, filteredRequests.length)} of{' '}
                {filteredRequests.length} requests
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(currentPage - 1)}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Rejection Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Leave Request</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this leave request from {selectedRequest?.user?.full_name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="rejection-reason">Rejection Reason</Label>
              <Textarea
                id="rejection-reason"
                placeholder="Enter the reason for rejection..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="mt-1"
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={isLoading || !rejectionReason.trim()}
            >
              Reject Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Rejection Dialog */}
      <Dialog open={isBulkRejectDialogOpen} onOpenChange={setIsBulkRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Multiple Leave Requests</DialogTitle>
            <DialogDescription>
              You are about to reject {getSelectedPendingCount()} pending leave requests. Please provide a reason for rejection.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="bulk-rejection-reason">Rejection Reason</Label>
              <Textarea
                id="bulk-rejection-reason"
                placeholder="Enter the reason for rejection..."
                value={bulkRejectionReason}
                onChange={(e) => setBulkRejectionReason(e.target.value)}
                className="mt-1"
                rows={4}
              />
            </div>
            <div className="bg-yellow-50 border border-yellow-200 rounded-md p-3">
              <div className="flex items-start">
                <XCircle className="h-5 w-5 text-yellow-600 mr-2 mt-0.5" />
                <div className="text-sm text-yellow-800">
                  <p>This action will reject {getSelectedPendingCount()} pending requests.</p>
                  <p>All selected employees will receive the same rejection reason.</p>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsBulkRejectDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleBulkReject}
              disabled={isLoading || !bulkRejectionReason.trim()}
            >
              Reject {getSelectedPendingCount()} Requests
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
            <DialogDescription>
              {deleteType === 'single'
                ? 'Are you sure you want to delete this leave request? This action cannot be undone.'
                : `Are you sure you want to delete ${selectedRequests.length} selected leave requests? This action cannot be undone.`
              }
            </DialogDescription>
          </DialogHeader>
          <div className="bg-red-50 border border-red-200 rounded-md p-4 my-4">
            <div className="flex items-start">
              <XCircle className="h-5 w-5 text-red-600 mr-2 mt-0.5" />
              <div className="text-sm text-red-800">
                <p className="font-semibold">Warning:</p>
                <p>This will permanently remove the leave request(s) from the database. All associated data including attachments will be lost.</p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsDeleteDialogOpen(false)
                setRequestToDelete(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteRequest}
              disabled={isLoading}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {deleteType === 'single' ? 'Delete Request' : `Delete ${selectedRequests.length} Requests`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}