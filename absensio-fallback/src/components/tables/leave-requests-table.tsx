'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { format, startOfDay, endOfDay } from 'date-fns'
import { Check, X, Paperclip, XCircle, CalendarIcon, FilterX } from 'lucide-react'
import { DateRange } from 'react-day-picker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getAvatarUrl } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { type LeaveRequest, type User } from '@/lib/types'
import { LeaveBalanceTooltip } from '@/components/ui/leave-balance-tooltip'
import { DateRangePicker } from '@/components/ui/date-range-picker'

const statusVariants = {
  pending: 'secondary',
  approved: 'default',
  rejected: 'destructive',
} as const

const leaveTypeLabels = {
  paid: 'Paid',
  unpaid: 'Unpaid',
  sick: 'Sick',
  maternity: 'Maternity',
  paternity: 'Paternity',
  emergency: 'Emergency',
}

interface LeaveRequestsTableProps {
  requests: LeaveRequest[]
  user?: User
  showActions?: boolean
  onRequestUpdate?: () => void
}

export function LeaveRequestsTable({
  requests,
  user,
  showActions = false,
  onRequestUpdate
}: LeaveRequestsTableProps) {
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false)
  const [requestToCancel, setRequestToCancel] = useState<string | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [dateRange, setDateRange] = useState<DateRange | undefined>()
  const [isClient, setIsClient] = useState(false)
  const supabase = createClient()

  // Fix hydration by ensuring time rendering only happens on client
  useEffect(() => {
    setIsClient(true)
  }, [])

  // Define date range presets
  const dateRangePresets = [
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
  ]

  // Filter requests based on date range
  const filteredRequests = useMemo(() => {
    if (!dateRange?.from) {
      return requests
    }

    const fromDate = startOfDay(dateRange.from)
    const toDate = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from)

    return requests.filter(request => {
      const requestDate = new Date(request.start_date)
      return requestDate >= fromDate && requestDate <= toDate
    })
  }, [requests, dateRange])

  const clearDateFilter = () => {
    setDateRange(undefined)
  }

  const handleApprove = async (requestId: string) => {
    setIsLoading(true)
    try {
      // First, get the leave request details
      const { data: leaveRequest, error: fetchError } = await supabase
        .from('leave_requests')
        .select('*, user:profiles!leave_requests_user_id_fkey(id, used_leave_days)')
        .eq('id', requestId)
        .single()

      if (fetchError || !leaveRequest) {
        toast.error('Failed to fetch leave request details')
        return
      }

      // Update the leave request status
      const { error: updateError } = await supabase
        .from('leave_requests')
        .update({
          status: 'approved',
          approver_id: user?.id,
          approved_at: new Date().toISOString(),
        })
        .eq('id', requestId)

      if (updateError) {
        toast.error(updateError.message)
        return
      }

      // If it's a paid leave, update the user's balance
      if (leaveRequest.type === 'paid' && leaveRequest.working_days && leaveRequest.user) {
        // IMPORTANT: Do NOT apply holiday adjustments here!
        // Holiday adjustments are applied when holidays are added/removed,
        // not during approval. The working_days already represents the correct
        // number of days to charge.
        const actualDaysToCharge = leaveRequest.working_days

        // Fetch fresh user profile to avoid stale data
        const { data: freshProfile } = await supabase
          .from('profiles')
          .select('used_leave_days')
          .eq('id', leaveRequest.user.id)
          .single()

        const currentUsedDays = freshProfile?.used_leave_days || 0
        const newUsedDays = currentUsedDays + actualDaysToCharge

        const { error: balanceError } = await supabase
          .from('profiles')
          .update({
            used_leave_days: newUsedDays,
            updated_at: new Date().toISOString()
          })
          .eq('id', leaveRequest.user.id)

        if (balanceError) {
          // Don't fail the approval, just continue
        }
      }

      toast.success(`${leaveRequest.type.charAt(0).toUpperCase() + leaveRequest.type.slice(1)} leave request approved${leaveRequest.type === 'paid' ? ` • ${leaveRequest.working_days} day(s) deducted from balance` : ''}`)
      if (onRequestUpdate) {
        onRequestUpdate()
      } else {
        // If no callback provided, refresh the page (for server components)
        window.location.reload()
      }
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  const handleReject = async (requestId: string, reason: string) => {
    setIsLoading(true)
    try {
      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'rejected',
          approver_id: user?.id,
          approved_at: new Date().toISOString(),
          rejection_reason: reason,
        })
        .eq('id', requestId)

      if (error) {
        toast.error(error.message)
        return
      }

      toast.success('Leave request rejected')
      setIsDialogOpen(false)
      setRejectionReason('')
      setSelectedRequest(null)
      if (onRequestUpdate) {
        onRequestUpdate()
      } else {
        // If no callback provided, refresh the page (for server components)
        window.location.reload()
      }
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  const openRejectDialog = (request: LeaveRequest) => {
    setSelectedRequest(request)
    setIsDialogOpen(true)
  }

  const openCancelDialog = (requestId: string) => {
    setRequestToCancel(requestId)
    setIsCancelDialogOpen(true)
  }

  const handleCancel = async () => {
    if (!requestToCancel) return

    setIsLoading(true)
    try {
      const response = await fetch(`/api/leave-requests/${requestToCancel}/cancel`, {
        method: 'DELETE',
      })

      const data = await response.json()

      if (!response.ok) {
        toast.error(data.error || 'Failed to cancel request')
        return
      }

      toast.success('Leave request cancelled successfully')
      setIsCancelDialogOpen(false)
      setRequestToCancel(null)

      if (onRequestUpdate) {
        onRequestUpdate()
      } else {
        // If no callback provided, refresh the page
        window.location.reload()
      }
    } catch (error) {
      console.error('Error cancelling request:', error)
      toast.error('An unexpected error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  // Show empty state for all requests
  if (requests.length === 0) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="text-center text-muted-foreground">
            No leave requests found
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-col space-y-4">
            <div>
              <CardTitle>Leave Requests</CardTitle>
              <CardDescription>
                {showActions ? 'Manage team leave requests' : 'Your leave request history'}
              </CardDescription>
            </div>

            {/* Date Range Filter */}
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Filter by date:</span>
              </div>
              <div className="flex gap-2">
                <DateRangePicker
                  date={dateRange}
                  onDateChange={setDateRange}
                  placeholder="Select date range..."
                  presets={dateRangePresets}
                  className="w-[280px]"
                />
                {dateRange?.from && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearDateFilter}
                    className="px-3"
                  >
                    <FilterX className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {filteredRequests.length !== requests.length && (
                <div className="text-sm text-muted-foreground">
                  Showing {filteredRequests.length} of {requests.length} requests
                </div>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredRequests.length === 0 && requests.length > 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No requests found for the selected date range.
              <Button
                variant="link"
                onClick={clearDateFilter}
                className="ml-2 p-0 h-auto font-normal"
              >
                Clear filter
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
              <TableHeader>
                <TableRow>
                  {showActions && <TableHead>Employee</TableHead>}
                  <TableHead>Type</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead>Days</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead className="w-[140px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRequests.map((request) => (
                  <LeaveBalanceTooltip key={request.id} request={request}>
                    <TableRow className="cursor-pointer hover:bg-muted/50 transition-colors">
                      {showActions && (
                        <TableCell className="font-medium">
                          {request.user?.id ? (
                            <Link
                              href={`/dashboard/profile/${request.user.id}`}
                              className="flex items-center gap-2 hover:text-primary transition-colors cursor-pointer"
                            >
                              <Avatar className="h-8 w-8">
                                <AvatarImage
                                  src={getAvatarUrl(request.user.avatar_url, request.user.email)}
                                  alt={request.user.full_name}
                                />
                                <AvatarFallback className="text-xs bg-gradient-to-br from-purple-400 to-purple-600 text-white">
                                  {request.user.full_name?.charAt(0).toUpperCase() || 'U'}
                                </AvatarFallback>
                              </Avatar>
                              <span>{request.user.full_name || 'Unknown'}</span>
                            </Link>
                          ) : (
                            <div className="flex items-center gap-2">
                              <Avatar className="h-8 w-8">
                                <AvatarFallback className="text-xs bg-gradient-to-br from-gray-400 to-gray-600 text-white">
                                  U
                                </AvatarFallback>
                              </Avatar>
                              <span>{request.user?.full_name || 'Unknown'}</span>
                            </div>
                          )}
                        </TableCell>
                      )}
                      <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {leaveTypeLabels[request.type]}
                        </Badge>
                        {request.attachments && Array.isArray(request.attachments) && request.attachments.length > 0 && (
                          <div className="flex items-center text-xs text-muted-foreground" title={`${request.attachments.length} attachment(s)`}>
                            <Paperclip className="h-3 w-3 mr-1" />
                            <span>{request.attachments.length}</span>
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {format(new Date(request.start_date), 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell>
                      {format(new Date(request.end_date), 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell>{request.working_days}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariants[request.status]}>
                        {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm">{format(new Date(request.created_at), 'MMM d, yyyy')}</span>
                        <span className="text-xs text-muted-foreground">
                          {isClient ? format(new Date(request.created_at), 'h:mm a') : '—'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {request.status === 'pending' ? (
                        <div className="flex gap-1">
                          {showActions && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleApprove(request.id)}
                                disabled={isLoading}
                                className="h-8 px-2"
                              >
                                <Check className="h-3 w-3 mr-1" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openRejectDialog(request)}
                                disabled={isLoading}
                                className="h-8 px-2"
                              >
                                <X className="h-3 w-3 mr-1" />
                                Reject
                              </Button>
                            </>
                          )}
                          {/* Cancel button visible to request owner when pending */}
                          {(!showActions || request.user_id === user?.id) && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openCancelDialog(request.id)}
                              disabled={isLoading}
                              className="h-8 px-2 text-red-600 hover:text-red-700"
                            >
                              <XCircle className="h-3 w-3 mr-1" />
                              Cancel
                            </Button>
                          )}
                        </div>
                      ) : (
                        <Badge variant={statusVariants[request.status]} className="text-xs">
                          {request.status}
                        </Badge>
                      )}
                    </TableCell>
                    </TableRow>
                  </LeaveBalanceTooltip>
                ))}
              </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Leave Request</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this leave request.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="reason">Rejection Reason</Label>
              <Textarea
                id="reason"
                placeholder="Explain why this request is being rejected..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setIsDialogOpen(false)
                  setRejectionReason('')
                  setSelectedRequest(null)
                }}
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  if (selectedRequest && rejectionReason.trim()) {
                    handleReject(selectedRequest.id, rejectionReason.trim())
                  }
                }}
                disabled={isLoading || !rejectionReason.trim()}
              >
                {isLoading ? 'Rejecting...' : 'Reject Request'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Confirmation Dialog */}
      <Dialog open={isCancelDialogOpen} onOpenChange={setIsCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Leave Request</DialogTitle>
            <DialogDescription>
              Are you sure you want to cancel this leave request? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                <strong>Note:</strong> This will permanently delete your pending leave request.
              </p>
            </div>
          </div>
          <div className="flex gap-2 justify-end mt-6">
            <Button
              variant="outline"
              onClick={() => {
                setIsCancelDialogOpen(false)
                setRequestToCancel(null)
              }}
              disabled={isLoading}
            >
              Keep Request
            </Button>
            <Button
              onClick={handleCancel}
              disabled={isLoading}
              className="bg-black hover:bg-gray-800 text-white"
            >
              {isLoading ? 'Cancelling...' : 'Yes, Cancel Request'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}