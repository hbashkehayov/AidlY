'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CalendarDays, Clock, CheckCircle, XCircle, History, FileText, Calendar } from 'lucide-react'
import { format, differenceInDays } from 'date-fns'

interface LeaveRequest {
  id: string
  type: string
  start_date: string
  end_date: string
  working_days: number
  status: string
  note?: string
  created_at: string
  approved_at?: string
  rejection_reason?: string
  approver?: {
    full_name: string
    email: string
  }
}

interface BalanceHistory {
  id: string
  old_value: string
  new_value: string
  change_reason: string
  created_at: string
  changed_by?: {
    full_name: string
    email: string
  }
}

interface LeaveHistoryProps {
  leaveRequests: LeaveRequest[]
  balanceHistory: BalanceHistory[]
  profileName: string
}

const statusColors = {
  approved: 'bg-green-100 text-green-800 border-green-300',
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  rejected: 'bg-red-100 text-red-800 border-red-300'
}

const statusIcons = {
  approved: CheckCircle,
  pending: Clock,
  rejected: XCircle
}

const leaveTypeColors = {
  paid: 'bg-blue-100 text-blue-800',
  unpaid: 'bg-gray-100 text-gray-800',
  sick: 'bg-red-100 text-red-800',
  maternity: 'bg-pink-100 text-pink-800',
  paternity: 'bg-purple-100 text-purple-800',
  emergency: 'bg-orange-100 text-orange-800'
}

export function LeaveHistory({ leaveRequests, balanceHistory, profileName }: LeaveHistoryProps) {
  const [showAllRequests, setShowAllRequests] = useState(false)

  const displayedRequests = showAllRequests ? leaveRequests : leaveRequests.slice(0, 8)

  const formatDateRange = (startDate: string, endDate: string) => {
    const start = new Date(startDate)
    const end = new Date(endDate)

    if (differenceInDays(end, start) === 0) {
      return format(start, 'MMM dd, yyyy')
    }

    return `${format(start, 'MMM dd')} - ${format(end, 'MMM dd, yyyy')}`
  }

  const LeaveRequestCard = ({ request }: { request: LeaveRequest }) => {
    const StatusIcon = statusIcons[request.status as keyof typeof statusIcons]

    return (
      <div className="p-4 border rounded-lg bg-card hover:shadow-md transition-shadow">
        <div className="flex justify-between items-start mb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-muted-foreground" />
            <span className="font-medium">{formatDateRange(request.start_date, request.end_date)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge className={leaveTypeColors[request.type as keyof typeof leaveTypeColors]}>
              {request.type}
            </Badge>
            <Badge className={statusColors[request.status as keyof typeof statusColors]}>
              <StatusIcon className="w-3 h-3 mr-1" />
              {request.status}
            </Badge>
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Working Days:</span>
            <span className="font-medium">{request.working_days}</span>
          </div>

          <div className="flex justify-between">
            <span className="text-muted-foreground">Requested:</span>
            <div className="text-right">
              <div>{format(new Date(request.created_at), 'MMM dd, yyyy')}</div>
              <div className="text-xs text-muted-foreground">{format(new Date(request.created_at), 'h:mm a')}</div>
            </div>
          </div>

          {request.approved_at && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Approved:</span>
              <div className="text-right">
                <div>{format(new Date(request.approved_at), 'MMM dd, yyyy')}</div>
                <div className="text-xs text-muted-foreground">{format(new Date(request.approved_at), 'h:mm a')}</div>
              </div>
            </div>
          )}

          {request.approver && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Approved by:</span>
              <span>{request.approver.full_name}</span>
            </div>
          )}

          {request.note && (
            <div className="mt-3 p-2 bg-muted/50 rounded text-xs">
              <strong>Note:</strong> {request.note}
            </div>
          )}

          {request.rejection_reason && (
            <div className="mt-3 p-2 bg-red-50 dark:bg-red-950/20 rounded text-xs border border-red-200 dark:border-red-800">
              <strong>Rejection Reason:</strong> {request.rejection_reason}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="w-5 h-5" />
          {profileName}'s Leave History
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="requests" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="requests" className="flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Leave Requests
            </TabsTrigger>
            <TabsTrigger value="balance" className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4" />
              Balance History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="requests" className="space-y-4">
            {leaveRequests.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Calendar className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No leave requests found</p>
              </div>
            ) : (
              <>
                <div className="grid gap-4">
                  {displayedRequests.map((request) => (
                    <LeaveRequestCard key={request.id} request={request} />
                  ))}
                </div>

                {leaveRequests.length > 8 && (
                  <div className="text-center pt-4">
                    <Button
                      variant="outline"
                      onClick={() => setShowAllRequests(!showAllRequests)}
                    >
                      {showAllRequests ? 'Show Less' : `Show All ${leaveRequests.length} Requests`}
                    </Button>
                  </div>
                )}
              </>
            )}
          </TabsContent>

          <TabsContent value="balance" className="space-y-4">
            {balanceHistory.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <History className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No balance changes found</p>
              </div>
            ) : (
              <div className="space-y-4">
                {balanceHistory.map((change) => {
                  const oldValue = parseFloat(change.old_value) || 0
                  const newValue = parseFloat(change.new_value) || 0
                  const difference = newValue - oldValue
                  const isIncrease = difference > 0
                  const isDecrease = difference < 0

                  return (
                    <div key={change.id} className="p-4 border rounded-lg bg-card">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="font-medium mb-2">
                            {change.change_reason || 'Balance Change'}
                          </div>
                          <div className="text-sm mb-2">
                            <span className="text-muted-foreground">From </span>
                            <span className="font-medium">{oldValue} days</span>
                            <span className="text-muted-foreground"> to </span>
                            <span className="font-medium">{newValue} days</span>
                          </div>
                          {difference !== 0 && (
                            <div className="text-sm mb-2">
                              <span className={`font-medium ${isIncrease ? 'text-green-600' : isDecrease ? 'text-red-600' : 'text-gray-600'}`}>
                                {isIncrease ? '+' : ''}{difference.toFixed(1)} days
                              </span>
                            </div>
                          )}
                          <div className="text-xs text-muted-foreground">
                            {format(new Date(change.created_at), 'MMMM dd, yyyy HH:mm')}
                            {change.changed_by?.full_name && (
                              <span> • by {change.changed_by.full_name}</span>
                            )}
                          </div>
                        </div>
                        <div className="ml-4">
                          {isIncrease && (
                            <Badge className="bg-green-100 text-green-800 border-green-200">
                              +{difference.toFixed(1)}
                            </Badge>
                          )}
                          {isDecrease && (
                            <Badge className="bg-red-100 text-red-800 border-red-200">
                              {difference.toFixed(1)}
                            </Badge>
                          )}
                          {difference === 0 && (
                            <Badge variant="outline">No Change</Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}