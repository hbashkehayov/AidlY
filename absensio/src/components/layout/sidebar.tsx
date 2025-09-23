'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { usePrefetch } from '@/lib/hooks/use-prefetch'
import { notificationEmitter } from '@/lib/utils/notifications'
import { 
  Home,
  Calendar,
  FileText,
  Users,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  UserCircle,
  ClipboardList,
  Upload,
  BarChart3,
  Briefcase,
  RefreshCw
} from 'lucide-react'

interface NavItem {
  name: string
  href: string
  icon: React.ElementType
  roles?: string[]
  badge?: number | string
  badgeColor?: string
}

interface NotificationCounts {
  pendingRequests?: number
  teamPendingRequests?: number
  newSickNotes?: number
  myPendingRequests?: number
}

export function Sidebar() {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [notificationCounts, setNotificationCounts] = useState<NotificationCounts>({})
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()
  
  // Use cache for user data
  const { getCurrentUser, setCurrentUser } = useAppCache()
  const { prefetchAll } = usePrefetch()
  const user = getCurrentUser()

  // Fetch notification counts
  const fetchNotificationCounts = async () => {
    try {
      // Get last visit time for sick notes
      const lastSickNotesVisit = localStorage.getItem('lastSickNotesVisit')
      const url = lastSickNotesVisit 
        ? `/api/notifications/counts?last_sick_notes_visit=${encodeURIComponent(lastSickNotesVisit)}`
        : '/api/notifications/counts'
        
      const response = await fetch(url)
      if (response.ok) {
        const data = await response.json()
        setNotificationCounts(data.counts || {})
      }
    } catch (error) {
      console.error('Error fetching notification counts:', error)
    }
  }

  useEffect(() => {
    async function getUser() {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role, full_name, team_id, annual_leave_days, used_leave_days')
          .eq('id', authUser.id)
          .single()
        
        if (profile) {
          const userData = {
            id: authUser.id,
            email: authUser.email!,
            full_name: (profile as any).full_name,
            role: (profile as any).role,
            team_id: (profile as any).team_id,
            annual_leave_days: (profile as any).annual_leave_days,
            used_leave_days: (profile as any).used_leave_days
          }
          
          setCurrentUser(userData)
        }
      }
    }
    
    if (!user) {
      getUser()
    }
  }, [supabase, user, setCurrentUser])

  // Fetch notification counts periodically
  useEffect(() => {
    if (user) {
      fetchNotificationCounts()
      
      // Refresh counts every 30 seconds
      const interval = setInterval(fetchNotificationCounts, 30000)
      
      return () => clearInterval(interval)
    }
  }, [user])

  // Refresh counts when route changes
  useEffect(() => {
    if (user) {
      fetchNotificationCounts()
    }
  }, [pathname, user])

  // Listen for notification refresh events
  useEffect(() => {
    const handleRefresh = () => {
      if (user) {
        fetchNotificationCounts()
      }
    }

    notificationEmitter.addEventListener('refresh', handleRefresh)
    
    return () => {
      notificationEmitter.removeEventListener('refresh', handleRefresh)
    }
  }, [user])

  const navSections = [
    {
      title: 'Main',
      items: [
        { name: 'Dashboard', href: '/dashboard', icon: Home, roles: ['employee', 'team_leader'] },
        { name: 'Admin Dashboard', href: '/admin-dashboard', icon: BarChart3, roles: ['admin'] },
        { name: 'Accountant Dashboard', href: '/accountant-dashboard', icon: BarChart3, roles: ['accountant'] },
        { name: 'Calendar', href: '/calendar', icon: Calendar },
        { name: 'My Profile', href: '/profile', icon: UserCircle },
      ]
    },
    {
      title: 'Leave Management',
      items: [
        { name: 'Request Leave', href: '/leave-request', icon: ClipboardList },
        { 
          name: 'My Requests', 
          href: '/my-requests', 
          icon: FileText,
          badge: notificationCounts.myPendingRequests || undefined,
          badgeColor: 'bg-yellow-500'
        },
        { 
          name: 'Sick Notes', 
          href: '/sick-notes', 
          icon: Upload,
          badge: user?.role === 'team_leader' || user?.role === 'admin' || user?.role === 'accountant' 
            ? notificationCounts.newSickNotes || undefined
            : undefined,
          badgeColor: 'bg-purple-500'
        },
        { 
          name: 'Team Requests', 
          href: '/team-requests', 
          icon: Users,
          roles: ['team_leader', 'admin'],
          badge: notificationCounts.teamPendingRequests || undefined,
          badgeColor: 'bg-red-500'
        },
      ]
    },
    {
      title: 'Administration',
      roles: ['admin', 'accountant'],
      items: [
        { name: 'Teams', href: '/admin/teams', icon: Briefcase, roles: ['admin'] },
        { name: 'Users', href: '/admin/users', icon: Users, roles: ['admin'] },
        { name: 'Reports', href: '/reports', icon: BarChart3, roles: ['admin', 'accountant'] },
        { name: 'Sick Notes Sync', href: '/admin/sick-notes-sync', icon: RefreshCw, roles: ['admin'] },
        { name: 'Settings', href: '/settings', icon: Settings, roles: ['admin'] },
      ]
    }
  ]

  const handleSignOut = async () => {
    // Clear all local storage and session storage
    localStorage.clear()
    sessionStorage.clear()
    
    // Sign out from Supabase
    await supabase.auth.signOut()
    
    // Clear any cached data
    router.refresh()
    
    // Force reload to login page to ensure clean state
    window.location.href = '/login'
  }

  const isActiveRoute = (href: string) => {
    return pathname === href || pathname.startsWith(href + '/')
  }

  const canViewSection = (section: any) => {
    if (!section.roles) return true
    return section.roles.includes(user?.role || '')
  }

  const canViewItem = (item: any) => {
    if (!item.roles) return true
    return item.roles.includes(user?.role || '')
  }

  if (!user) return null

  return (
    <aside className={`
      fixed left-0 top-0 h-full bg-white border-r border-gray-200 z-40 transition-all duration-300
      ${isCollapsed ? 'w-20' : 'w-64'}
    `}>
      {/* Logo */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-gray-200">
        <Link href={
          user?.role === 'admin' ? '/admin-dashboard' : 
          user?.role === 'accountant' ? '/accountant-dashboard' : 
          '/dashboard'
        } className="flex items-center gap-3">
          <Image
            src="/logo.png"
            alt="Absensio"
            width={32}
            height={32}
            className="rounded-lg flex-shrink-0"
          />
          {!isCollapsed && (
            <span className="text-xl font-bold text-gray-900">Absensio</span>
          )}
        </Link>
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg"
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* User Info */}
      <div className={`p-4 border-b border-gray-200 ${isCollapsed ? 'px-3' : ''}`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
            <span className="text-blue-600 font-semibold text-sm">
              {user.email.charAt(0).toUpperCase()}
            </span>
          </div>
          {!isCollapsed && (
            <div className="overflow-hidden">
              <p className="text-sm font-medium text-gray-900 truncate">
                {user.full_name || user.email.split('@')[0]}
              </p>
              <p className="text-xs text-gray-500 capitalize">
                {user.role.replace('_', ' ')}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-4">
        {navSections.map((section, idx) => {
          if (!canViewSection(section)) return null
          
          return (
            <div key={idx} className="mb-6">
              {!isCollapsed && section.title && (
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  {section.title}
                </h3>
              )}
              <div className="space-y-1">
                {section.items.map((item: NavItem) => {
                  if (!canViewItem(item)) return null
                  const Icon = item.icon
                  
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      className={`
                        flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors relative
                        ${isActiveRoute(item.href)
                          ? 'bg-blue-50 text-blue-600'
                          : 'text-gray-700 hover:bg-gray-50'
                        }
                      `}
                      title={isCollapsed ? item.name : undefined}
                      onMouseEnter={() => {
                        // Prefetch data based on route
                        if (item.href.includes('/calendar')) {
                          prefetchAll()
                        } else if (item.href.includes('/admin')) {
                          prefetchAll()
                        }
                      }}
                    >
                      <Icon className="w-5 h-5 flex-shrink-0" />
                      {!isCollapsed && (
                        <>
                          <span className="flex-1">{item.name}</span>
                          {item.badge && (
                            <span className={`
                              px-2 py-0.5 text-xs text-white rounded-full animate-pulse
                              ${item.badgeColor || 'bg-red-500'}
                            `}>
                              {typeof item.badge === 'number' && item.badge > 99 ? '99+' : item.badge}
                            </span>
                          )}
                        </>
                      )}
                      {isCollapsed && item.badge && (
                        <span className={`
                          absolute -top-1 -right-1 flex items-center justify-center
                          min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white rounded-full animate-pulse
                          ${item.badgeColor || 'bg-red-500'}
                        `}>
                          {typeof item.badge === 'number' && item.badge > 9 ? '9+' : item.badge}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      {/* Sign Out */}
      <div className="p-4 border-t border-gray-200">
        <button
          onClick={handleSignOut}
          className={`
            flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors
          `}
          title={isCollapsed ? 'Sign Out' : undefined}
        >
          <LogOut className="w-5 h-5 flex-shrink-0" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  )
}