'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'

// Types for cached data
interface User {
  id: string
  email: string
  full_name?: string
  role: 'admin' | 'employee' | 'team_leader' | 'accountant'
  team_id?: string
  annual_leave_days?: number
  used_leave_days?: number
}

interface Team {
  id: string
  name: string
  description?: string
  team_leader_id?: string
  max_on_leave?: number
}

interface LeaveRequest {
  id: string
  user_id: string
  start_date: string
  end_date: string
  type: 'paid' | 'unpaid' | 'sick'
  status: 'pending' | 'approved' | 'rejected'
  notes?: string
  profiles: {
    full_name: string
    team_id: string
    teams?: {
      name: string
    }
  }
}

interface AppCache {
  // User data
  currentUser: User | null
  users: User[]
  teams: Team[]
  
  // Leave requests by month (for calendar optimization)
  leaveRequests: Map<string, LeaveRequest[]>
  
  // Dashboard stats
  dashboardStats: {
    totalEmployees?: number
    pendingRequests?: number
    employeesOnLeave?: number
    lastUpdated?: number
  }
  
  // Loading states
  loading: {
    users: boolean
    teams: boolean
    leaveRequests: boolean
    dashboardStats: boolean
  }
}

interface AppCacheContextType {
  cache: AppCache
  
  // Cache update methods
  setCurrentUser: (user: User | null) => void
  setUsers: (users: User[]) => void
  setTeams: (teams: Team[]) => void
  setLeaveRequestsForMonth: (month: string, requests: LeaveRequest[]) => void
  setDashboardStats: (stats: any) => void
  
  // Cache retrieval methods
  getCurrentUser: () => User | null
  getUsers: () => User[]
  getTeams: () => Team[]
  getLeaveRequestsForMonth: (month: string) => LeaveRequest[] | null
  getDashboardStats: () => any
  
  // Loading state methods
  setLoading: (key: keyof AppCache['loading'], loading: boolean) => void
  isLoading: (key: keyof AppCache['loading']) => boolean
  
  // Cache invalidation
  invalidateCache: (keys?: string[]) => void
  clearCache: () => void
}

const AppCacheContext = createContext<AppCacheContextType | undefined>(undefined)

const initialCache: AppCache = {
  currentUser: null,
  users: [],
  teams: [],
  leaveRequests: new Map(),
  dashboardStats: {},
  loading: {
    users: false,
    teams: false,
    leaveRequests: false,
    dashboardStats: false
  }
}

export function AppCacheProvider({ children }: { children: React.ReactNode }) {
  const [cache, setCache] = useState<AppCache>(initialCache)

  // User methods
  const setCurrentUser = useCallback((user: User | null) => {
    setCache(prev => ({ ...prev, currentUser: user }))
  }, [])

  const setUsers = useCallback((users: User[]) => {
    setCache(prev => ({ ...prev, users }))
  }, [])

  const setTeams = useCallback((teams: Team[]) => {
    setCache(prev => ({ ...prev, teams }))
  }, [])

  const setLeaveRequestsForMonth = useCallback((month: string, requests: LeaveRequest[]) => {
    setCache(prev => ({
      ...prev,
      leaveRequests: new Map(prev.leaveRequests).set(month, requests)
    }))
  }, [])

  const setDashboardStats = useCallback((stats: any) => {
    setCache(prev => ({
      ...prev,
      dashboardStats: { ...stats, lastUpdated: Date.now() }
    }))
  }, [])

  // Getter methods
  const getCurrentUser = useCallback(() => cache.currentUser, [cache.currentUser])
  const getUsers = useCallback(() => cache.users, [cache.users])
  const getTeams = useCallback(() => cache.teams, [cache.teams])
  const getLeaveRequestsForMonth = useCallback((month: string) => {
    return cache.leaveRequests.get(month) || null
  }, [cache.leaveRequests])
  const getDashboardStats = useCallback(() => cache.dashboardStats, [cache.dashboardStats])

  // Loading state methods
  const setLoading = useCallback((key: keyof AppCache['loading'], loading: boolean) => {
    setCache(prev => ({
      ...prev,
      loading: { ...prev.loading, [key]: loading }
    }))
  }, [])

  const isLoading = useCallback((key: keyof AppCache['loading']) => {
    return cache.loading[key]
  }, [cache.loading])

  // Cache invalidation methods
  const invalidateCache = useCallback((keys?: string[]) => {
    if (!keys) {
      // Invalidate all
      setCache(initialCache)
      return
    }

    setCache(prev => {
      const newCache = { ...prev }
      keys.forEach(key => {
        switch (key) {
          case 'users':
            newCache.users = []
            break
          case 'teams':
            newCache.teams = []
            break
          case 'leaveRequests':
            newCache.leaveRequests = new Map()
            break
          case 'dashboardStats':
            newCache.dashboardStats = {}
            break
        }
      })
      return newCache
    })
  }, [])

  const clearCache = useCallback(() => {
    setCache(initialCache)
  }, [])

  // Automatic cache invalidation (5 minutes for dashboard stats)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      const statsAge = now - (cache.dashboardStats.lastUpdated || 0)
      
      if (statsAge > 5 * 60 * 1000) { // 5 minutes
        setCache(prev => ({
          ...prev,
          dashboardStats: {}
        }))
      }
    }, 60000) // Check every minute

    return () => clearInterval(interval)
  }, [cache.dashboardStats.lastUpdated])

  const contextValue: AppCacheContextType = {
    cache,
    setCurrentUser,
    setUsers,
    setTeams,
    setLeaveRequestsForMonth,
    setDashboardStats,
    getCurrentUser,
    getUsers,
    getTeams,
    getLeaveRequestsForMonth,
    getDashboardStats,
    setLoading,
    isLoading,
    invalidateCache,
    clearCache
  }

  return (
    <AppCacheContext.Provider value={contextValue}>
      {children}
    </AppCacheContext.Provider>
  )
}

export function useAppCache() {
  const context = useContext(AppCacheContext)
  if (context === undefined) {
    throw new Error('useAppCache must be used within an AppCacheProvider')
  }
  return context
}