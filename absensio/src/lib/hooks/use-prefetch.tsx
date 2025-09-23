'use client'

import { useEffect, useCallback } from 'react'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { format, startOfMonth, endOfMonth } from 'date-fns'
import { apiGet } from '@/lib/utils/api-client'

export function usePrefetch() {
  const {
    getCurrentUser,
    getUsers,
    getTeams,
    getLeaveRequestsForMonth,
    getDashboardStats,
    setUsers,
    setTeams,
    setLeaveRequestsForMonth,
    setDashboardStats,
    setLoading,
    isLoading
  } = useAppCache()

  // Prefetch users if not cached
  const prefetchUsers = useCallback(async () => {
    if (getUsers().length > 0 || isLoading('users')) return

    setLoading('users', true)
    try {
      const data = await apiGet('/api/users')
      const users = data?.data || []
      
      if (users) {
        setUsers(users)
      }
    } catch (error) {
      console.error('Failed to prefetch users:', error)
    } finally {
      setLoading('users', false)
    }
  }, [getUsers, setUsers, isLoading, setLoading])

  // Prefetch teams if not cached
  const prefetchTeams = useCallback(async () => {
    if (getTeams().length > 0 || isLoading('teams')) return

    setLoading('teams', true)
    try {
      const data = await apiGet('/api/teams')
      const teams = data?.data || []
      
      if (teams) {
        setTeams(teams)
      }
    } catch (error) {
      console.error('Failed to prefetch teams:', error)
    } finally {
      setLoading('teams', false)
    }
  }, [getTeams, setTeams, isLoading, setLoading])

  // Prefetch leave requests for current and next month
  const prefetchLeaveRequests = useCallback(async () => {
    const currentDate = new Date()
    const currentMonth = format(currentDate, 'yyyy-MM')
    const nextMonth = format(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1), 'yyyy-MM')

    // Prefetch current month if not cached
    if (!getLeaveRequestsForMonth(currentMonth) && !isLoading('leaveRequests')) {
      setLoading('leaveRequests', true)
      try {
        const startDate = startOfMonth(currentDate)
        const endDate = endOfMonth(currentDate)
        
        const data = await apiGet('/api/leave-requests', {
          params: {
            start_date: format(startDate, 'yyyy-MM-dd'),
            end_date: format(endDate, 'yyyy-MM-dd'),
            status: 'approved'
          }
        })

        const requests = data?.data || []
        if (requests) {
          setLeaveRequestsForMonth(currentMonth, requests)
        }
      } catch (error) {
        console.error('Failed to prefetch current month leave requests:', error)
      }
    }

    // Prefetch next month in background
    if (!getLeaveRequestsForMonth(nextMonth)) {
      setTimeout(async () => {
        try {
          const nextMonthDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1)
          const startDate = startOfMonth(nextMonthDate)
          const endDate = endOfMonth(nextMonthDate)
          
          const data = await apiGet('/api/leave-requests', {
            params: {
              start_date: format(startDate, 'yyyy-MM-dd'),
              end_date: format(endDate, 'yyyy-MM-dd'),
              status: 'approved'
            }
          })

          const requests = data?.data || []
          if (requests) {
            setLeaveRequestsForMonth(nextMonth, requests)
          }
        } catch (error) {
          console.error('Failed to prefetch next month leave requests:', error)
        }
      }, 1000) // Delay background prefetch
    }

    setLoading('leaveRequests', false)
  }, [getLeaveRequestsForMonth, setLeaveRequestsForMonth, isLoading, setLoading])

  // Prefetch dashboard stats
  const prefetchDashboardStats = useCallback(async () => {
    const stats = getDashboardStats()
    const isStale = !stats.lastUpdated || (Date.now() - stats.lastUpdated > 5 * 60 * 1000)
    
    if (!isStale || isLoading('dashboardStats')) return

    setLoading('dashboardStats', true)
    try {
      const data = await apiGet('/api/dashboard/stats')
      const stats = data?.data || {}
      
      setDashboardStats({
        totalEmployees: stats.totalEmployees || 0,
        pendingRequests: stats.pendingRequests || 0,
        employeesOnLeave: stats.employeesOnLeave || 0,
        lastUpdated: stats.lastUpdated
      })
    } catch (error) {
      console.error('Failed to prefetch dashboard stats:', error)
    } finally {
      setLoading('dashboardStats', false)
    }
  }, [getDashboardStats, setDashboardStats, isLoading, setLoading])

  // Prefetch all common data
  const prefetchAll = useCallback(async () => {
    const user = getCurrentUser()
    if (!user) return

    // Run prefetches in parallel but prioritize based on user role
    if (user.role === 'admin') {
      // Admins need everything
      await Promise.all([
        prefetchUsers(),
        prefetchTeams(),
        prefetchDashboardStats()
      ])
      // Prefetch leave requests after other critical data
      setTimeout(() => prefetchLeaveRequests(), 500)
    } else if (user.role === 'team_leader') {
      // Team leaders need teams and stats
      await Promise.all([
        prefetchTeams(),
        prefetchDashboardStats()
      ])
      setTimeout(() => prefetchLeaveRequests(), 500)
    } else {
      // Employees mainly need calendar data
      prefetchLeaveRequests()
    }
  }, [getCurrentUser, prefetchUsers, prefetchTeams, prefetchDashboardStats, prefetchLeaveRequests])

  // Auto-prefetch on user change
  useEffect(() => {
    const user = getCurrentUser()
    if (user) {
      // Delay initial prefetch to let the page load first
      setTimeout(() => prefetchAll(), 100)
    }
  }, [getCurrentUser, prefetchAll])

  return {
    prefetchUsers,
    prefetchTeams,
    prefetchLeaveRequests,
    prefetchDashboardStats,
    prefetchAll
  }
}