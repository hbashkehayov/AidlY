'use client'

import { useState, useEffect, useRef } from 'react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/client'
import { type LeaveRequest, type User } from '@/lib/types'

interface LeaveBalanceData {
  currentBalance: number
  balanceAfterApproval: number
  annualLeavedays: number
  usedLeaveDays: number
  carryForwardDays: number
}

interface LeaveBalanceTooltipProps {
  request: LeaveRequest
  children: React.ReactNode
  className?: string
}

export function LeaveBalanceTooltip({ request, children, className }: LeaveBalanceTooltipProps) {
  const [balanceData, setBalanceData] = useState<LeaveBalanceData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tooltipAlign, setTooltipAlign] = useState<'start' | 'center' | 'end'>('center')
  const triggerRef = useRef<HTMLButtonElement>(null)

  const determineTooltipAlignment = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const viewportHeight = window.innerHeight

      // If element is in the bottom third, align tooltip to bottom of trigger (end)
      if (rect.bottom > viewportHeight * 0.75) {
        setTooltipAlign('end')
      }
      // If element is in the top third, align tooltip to top of trigger (start)
      else if (rect.top < viewportHeight * 0.25) {
        setTooltipAlign('start')
      }
      // Default to center alignment for middle positions
      else {
        setTooltipAlign('center')
      }
    }
  }

  const fetchBalanceData = async () => {
    if (!request.user_id || loading) return

    setLoading(true)
    setError(null)
    determineTooltipAlignment()

    try {
      const supabase = createClient()

      // Fetch user's current balance data
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('annual_leave_days, used_leave_days, carry_forward_days, current_year')
        .eq('id', request.user_id)
        .single()

      if (profileError) {
        throw new Error('Failed to fetch user balance')
      }

      if (profile) {
        const currentYear = profile.current_year || new Date().getFullYear()

        // Get all approved paid leave requests for the current year to calculate actual used days
        const { data: approvedRequests } = await supabase
          .from('leave_requests')
          .select('working_days, start_date')
          .eq('user_id', request.user_id)
          .eq('type', 'paid')
          .eq('status', 'approved')
          .gte('start_date', `${currentYear}-01-01`)
          .lte('start_date', `${currentYear}-12-31`)

        // Calculate actual used days from approved requests
        const actualUsedDays = approvedRequests?.reduce((sum, req) => sum + (req.working_days || 0), 0) || 0

        // Use actual approved days instead of the potentially incorrect profile field
        const usedDays = actualUsedDays

        // Total available = annual days + carry forward - used days
        const totalEntitlement = (profile.annual_leave_days || 0) + (profile.carry_forward_days || 0)
        const currentBalance = totalEntitlement - usedDays

        // Calculate balance after approval (only for paid leave)
        let balanceAfterApproval = currentBalance
        if (request.type === 'paid' && request.status === 'pending') {
          balanceAfterApproval = currentBalance - request.working_days
        }

        setBalanceData({
          currentBalance,
          balanceAfterApproval,
          annualLeavedays: profile.annual_leave_days,
          usedLeaveDays: usedDays,
          carryForwardDays: profile.carry_forward_days || 0
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load balance data')
    } finally {
      setLoading(false)
    }
  }

  const formatDays = (days: number) => {
    return `${days} day${days !== 1 ? 's' : ''}`
  }

  const getBalanceColor = (balance: number) => {
    if (balance < 0) return 'text-red-600'
    if (balance <= 5) return 'text-amber-600'
    return 'text-green-600'
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          asChild
          onMouseEnter={fetchBalanceData}
          className={className}
          ref={triggerRef}
        >
          {children}
        </TooltipTrigger>
        <TooltipContent
          side="left"
          className="w-80 p-4 space-y-3 max-h-96 overflow-y-auto animate-[tooltip-fade-in_0.2s_ease-out] data-[state=closed]:animate-[tooltip-fade-out_0.15s_ease-in] shadow-lg"
          sideOffset={10}
          align={tooltipAlign}
          avoidCollisions={true}
          collisionPadding={20}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-sm">Leave Balance Info</h4>
              <Badge variant="outline" className="text-xs">
                {request.user?.full_name || 'Unknown User'}
              </Badge>
            </div>

            {loading && (
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            )}

            {error && (
              <div className="text-red-600 text-xs">
                {error}
              </div>
            )}

            {balanceData && !loading && !error && (
              <div className="space-y-3 text-xs">
                {/* Current Balance */}
                <div className="flex justify-between items-center py-1 border-b">
                  <span className="text-muted-foreground">Current Balance:</span>
                  <span className={`font-medium ${getBalanceColor(balanceData.currentBalance)}`}>
                    {formatDays(balanceData.currentBalance)}
                  </span>
                </div>

                {/* Request Details */}
                <div className="bg-muted/50 p-2 rounded text-xs space-y-1">
                  <div className="flex justify-between">
                    <span>Request Type:</span>
                    <Badge variant="outline" className="h-5 text-xs">
                      {request.type.charAt(0).toUpperCase() + request.type.slice(1)}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span>Days Requested:</span>
                    <span className="font-medium">{formatDays(request.working_days)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Status:</span>
                    <Badge
                      variant={request.status === 'pending' ? 'secondary' : request.status === 'approved' ? 'default' : 'destructive'}
                      className="h-5 text-xs"
                    >
                      {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                    </Badge>
                  </div>
                </div>

                {/* Balance After Approval (only for pending paid leave) */}
                {request.type === 'paid' && request.status === 'pending' && (
                  <div className="flex justify-between items-center py-1 border-b">
                    <span className="text-muted-foreground">Balance After Approval:</span>
                    <span className={`font-medium ${getBalanceColor(balanceData.balanceAfterApproval)}`}>
                      {formatDays(balanceData.balanceAfterApproval)}
                    </span>
                  </div>
                )}

                {/* Warning for negative balance */}
                {request.type === 'paid' && request.status === 'pending' && balanceData.balanceAfterApproval < 0 && (
                  <div className="bg-red-50 border border-red-200 text-red-700 p-2 rounded text-xs">
                    ⚠️ This request would result in a negative balance of {formatDays(Math.abs(balanceData.balanceAfterApproval))}
                  </div>
                )}

                {/* Balance Breakdown */}
                <div className="space-y-1 pt-2 border-t text-xs">
                  <div className="text-muted-foreground font-medium mb-1">Balance Breakdown:</div>
                  <div className="flex justify-between">
                    <span>Annual Entitlement:</span>
                    <span>{formatDays(balanceData.annualLeavedays)}</span>
                  </div>
                  {balanceData.carryForwardDays > 0 && (
                    <div className="flex justify-between">
                      <span>Carry Forward:</span>
                      <span className="text-blue-600">{formatDays(balanceData.carryForwardDays)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Used This Year:</span>
                    <span className="text-red-600">{formatDays(balanceData.usedLeaveDays)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t font-medium">
                    <span>Available Balance:</span>
                    <span className={getBalanceColor(balanceData.currentBalance)}>{formatDays(balanceData.currentBalance)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}