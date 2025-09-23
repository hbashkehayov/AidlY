'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { type User } from '@/lib/types'

interface LeaveBalance {
  annual: number
  carryForward: number
  used: number
  remaining: number
  currentYear: number
  needsReset: boolean
  isLoading: boolean
}

export function useLeaveBalance(user: User | null) {
  const [balance, setBalance] = useState<LeaveBalance>({
    annual: 0,
    carryForward: 0,
    used: 0,
    remaining: 0,
    currentYear: new Date().getFullYear(),
    needsReset: false,
    isLoading: true
  })

  const supabase = createClient()

  useEffect(() => {
    if (!user) {
      setBalance(prev => ({ ...prev, isLoading: false }))
      return
    }

    checkAndLoadBalance()

    // Check balance every minute to catch year changes
    const interval = setInterval(checkAndLoadBalance, 60000)

    return () => clearInterval(interval)
  }, [user])

  const checkAndLoadBalance = async () => {
    if (!user) return

    try {
      // Check if reset is needed
      const response = await fetch('/api/leave-balance/reset', {
        method: 'GET',
      })

      if (response.ok) {
        const data = await response.json()

        // If user needs reset and it's January, trigger automatic reset
        if (data.needsReset) {
          const currentDate = new Date()
          const currentMonth = currentDate.getMonth()

          // Auto-trigger reset in January (month 0) or if more than 30 days into new year
          if (currentMonth === 0 || currentDate.getDate() > 30) {
            await triggerUserReset()
            return // Will reload balance after reset
          }
        }

        // Update balance from response
        setBalance({
          annual: data.balance.annual,
          carryForward: data.balance.carryForward || 0,
          used: data.balance.used,
          remaining: data.balance.remaining,
          currentYear: data.currentYear,
          needsReset: data.needsReset,
          isLoading: false
        })
      }
    } catch (error) {
      console.error('Error checking leave balance:', error)

      // Fallback to calculating from leave requests
      await calculateFromRequests()
    }
  }

  const calculateFromRequests = async () => {
    if (!user) return

    try {
      // Get user's profile for annual leave days
      const { data: profile } = await supabase
        .from('profiles')
        .select('annual_leave_days, current_year')
        .eq('id', user.id)
        .single()

      // Get leave requests for current year
      const currentYear = new Date().getFullYear()
      const { data: leaveRequests } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'approved')
        .gte('start_date', `${currentYear}-01-01`)
        .lte('start_date', `${currentYear}-12-31`)

      // Calculate used days
      const usedDays = leaveRequests?.reduce((total, request) => {
        if (request.type === 'paid') {
          return total + (request.working_days || 0)
        }
        return total
      }, 0) || 0

      setBalance({
        annual: profile?.annual_leave_days || 0,
        carryForward: 0, // No carry forward in current schema
        used: usedDays,
        remaining: (profile?.annual_leave_days || 0) - usedDays,
        currentYear: profile?.current_year || currentYear,
        needsReset: (profile?.current_year || currentYear) < currentYear,
        isLoading: false
      })
    } catch (error) {
      console.error('Error calculating leave balance:', error)
      setBalance(prev => ({ ...prev, isLoading: false }))
    }
  }

  const triggerUserReset = async () => {
    try {
      const response = await fetch('/api/leave-balance/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user?.id,
          carryForwardDays: 0 // Could be made configurable
        })
      })

      if (response.ok) {
        // Reload balance after reset
        await checkAndLoadBalance()
      }
    } catch (error) {
      console.error('Error triggering reset:', error)
    }
  }

  return {
    ...balance,
    refresh: checkAndLoadBalance,
    triggerReset: triggerUserReset
  }
}