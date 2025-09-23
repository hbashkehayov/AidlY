'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { format, differenceInDays, parseISO } from 'date-fns'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/client'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { calculateWorkingDays } from '@/lib/utils/working-days'
import { CalendarDays, AlertCircle, CheckCircle, Clock, XCircle } from 'lucide-react'

interface LeaveRequest {
  id: string
  type: 'paid' | 'unpaid' | 'sick'
  start_date: string
  end_date: string
  status: 'pending' | 'approved' | 'rejected'
  note: string
  created_at: string
  rejection_reason?: string
}

interface LeaveBalance {
  annual_leave_days: number
  used_leave_days: number
  remaining_days: number
}

export default function LeaveRequestPage() {
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [leaveType, setLeaveType] = useState<'paid' | 'unpaid' | 'sick'>('paid')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [note, setNote] = useState('')
  const [recentRequests, setRecentRequests] = useState<LeaveRequest[]>([])
  const [leaveBalance, setLeaveBalance] = useState<LeaveBalance | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [workingDays, setWorkingDays] = useState(0)
  
  const router = useRouter()
  const supabase = createClient()
  const { getCurrentUser } = useAppCache()
  const user = getCurrentUser()

  useEffect(() => {
    if (user) {
      fetchLeaveData()
    }
  }, [user])

  useEffect(() => {
    if (startDate && endDate) {
      const start = parseISO(startDate)
      const end = parseISO(endDate)
      if (start <= end) {
        const days = calculateWorkingDays(start, end)
        setWorkingDays(days)
      } else {
        setWorkingDays(0)
      }
    } else {
      setWorkingDays(0)
    }
  }, [startDate, endDate])

  const fetchLeaveData = async () => {
    setLoading(true)
    try {
      // Fetch user's leave balance
      const { data: profile } = await supabase
        .from('profiles')
        .select('annual_leave_days, used_leave_days')
        .eq('id', user?.id)
        .single()

      if (profile) {
        setLeaveBalance({
          annual_leave_days: profile.annual_leave_days,
          used_leave_days: profile.used_leave_days,
          remaining_days: profile.annual_leave_days - profile.used_leave_days
        })
      }

      // Fetch recent leave requests
      const { data: requests } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })
        .limit(5)

      if (requests) {
        setRecentRequests(requests)
      }
    } catch (error) {
      console.error('Error fetching leave data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setSubmitting(true)

    try {
      const response = await fetch('/api/leave-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: leaveType,
          start_date: startDate,
          end_date: endDate,
          note: note
        })
      })

      const result = await response.json()

      if (!response.ok) {
        setError(result.error || 'Failed to submit leave request')
      } else {
        setSuccess('Leave request submitted successfully!')
        // Reset form
        setLeaveType('paid')
        setStartDate('')
        setEndDate('')
        setNote('')
        // Refresh data
        fetchLeaveData()
        // Redirect after a short delay based on user role
        setTimeout(() => {
          const redirectPath = user?.role === 'admin' ? '/admin-dashboard' : '/dashboard'
          router.push(redirectPath)
        }, 2000)
      }
    } catch (error) {
      setError('An unexpected error occurred. Please try again.')
    } finally {
      setSubmitting(false)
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

  const getLeaveTypeBadge = (type: string) => {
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

  const getMinDate = () => {
    const today = new Date()
    return today.toISOString().split('T')[0]
  }

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-6"></div>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="h-64 bg-gray-200 rounded"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Request Leave</h1>
        <p className="text-gray-600 mt-2">Submit a new leave request for approval</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Leave Balance Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Leave Balance</CardTitle>
            <CardDescription>Your current leave allocation</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Annual Allowance</span>
                <span className="font-semibold">{leaveBalance?.annual_leave_days || 0} days</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Used Days</span>
                <span className="font-semibold text-orange-600">{leaveBalance?.used_leave_days || 0} days</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Remaining Days</span>
                <span className="font-semibold text-green-600">{leaveBalance?.remaining_days || 0} days</span>
              </div>
            </div>
            <div className="pt-3 border-t">
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all"
                  style={{
                    width: `${leaveBalance ? (leaveBalance.used_leave_days / leaveBalance.annual_leave_days) * 100 : 0}%`
                  }}
                ></div>
              </div>
              <p className="text-xs text-gray-600 mt-2">
                {leaveBalance ? Math.round((leaveBalance.used_leave_days / leaveBalance.annual_leave_days) * 100) : 0}% used
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Leave Request Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">New Leave Request</CardTitle>
            <CardDescription>Fill in the details for your leave request</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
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

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="type">Leave Type</Label>
                  <Select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as 'paid' | 'unpaid' | 'sick')}
                    required
                  >
                    <SelectItem value="paid">Paid Leave</SelectItem>
                    <SelectItem value="unpaid">Unpaid Leave</SelectItem>
                    <SelectItem value="sick">Sick Leave</SelectItem>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Working Days</Label>
                  <div className="flex items-center h-11 px-3 bg-gray-50 rounded-lg border border-gray-200">
                    <CalendarDays className="w-5 h-5 text-gray-500 mr-2" />
                    <span className="font-semibold">{workingDays} days</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="start_date">Start Date</Label>
                  <Input
                    id="start_date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    min={getMinDate()}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="end_date">End Date</Label>
                  <Input
                    id="end_date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    min={startDate || getMinDate()}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="note">Reason / Notes (Optional)</Label>
                <textarea
                  id="note"
                  className="flex min-h-[100px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                  placeholder="Provide additional details about your leave request..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              {leaveType === 'paid' && leaveBalance && workingDays > leaveBalance.remaining_days && (
                <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 px-4 py-3 rounded-lg flex items-start">
                  <AlertCircle className="w-5 h-5 mt-0.5 mr-2 flex-shrink-0" />
                  <span className="text-sm">
                    You are requesting {workingDays} days but only have {leaveBalance.remaining_days} days remaining.
                  </span>
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const redirectPath = user?.role === 'admin' ? '/admin-dashboard' : '/dashboard'
                    router.push(redirectPath)
                  }}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={submitting || (leaveType === 'paid' && leaveBalance && workingDays > leaveBalance.remaining_days)}
                >
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Recent Requests */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Recent Leave Requests</CardTitle>
          <CardDescription>Your last 5 leave requests</CardDescription>
        </CardHeader>
        <CardContent>
          {recentRequests.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No leave requests found</p>
          ) : (
            <div className="space-y-4">
              {recentRequests.map((request) => (
                <div key={request.id} className="border rounded-lg p-4 hover:bg-gray-50 transition-colors">
                  <div className="flex justify-between items-start">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        {getLeaveTypeBadge(request.type)}
                        {getStatusBadge(request.status)}
                      </div>
                      <div className="text-sm space-y-1">
                        <p>
                          <span className="text-gray-600">Period:</span>{' '}
                          {format(parseISO(request.start_date), 'MMM dd, yyyy')} -{' '}
                          {format(parseISO(request.end_date), 'MMM dd, yyyy')}
                        </p>
                        <p>
                          <span className="text-gray-600">Duration:</span>{' '}
                          {calculateWorkingDays(parseISO(request.start_date), parseISO(request.end_date))} working days
                        </p>
                        {request.note && (
                          <p>
                            <span className="text-gray-600">Note:</span> {request.note}
                          </p>
                        )}
                        {request.rejection_reason && (
                          <p className="text-red-600">
                            <span className="font-medium">Rejection reason:</span> {request.rejection_reason}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-gray-500">
                        {format(parseISO(request.created_at), 'MMM dd, yyyy')}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}