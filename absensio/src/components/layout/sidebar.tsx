'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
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
  Bell,
  Briefcase
} from 'lucide-react'

interface User {
  id: string
  email: string
  full_name?: string
  role: 'admin' | 'employee' | 'team_leader' | 'accountant'
}

interface NavItem {
  name: string
  href: string
  icon: React.ElementType
  roles?: string[]
  badge?: number
}

export function Sidebar() {
  const [user, setUser] = useState<User | null>(null)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [notifications, setNotifications] = useState(0)
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function getUser() {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role, full_name')
          .eq('id', authUser.id)
          .single()
        
        if (profile) {
          setUser({
            id: authUser.id,
            email: authUser.email!,
            full_name: profile.full_name,
            role: profile.role
          })

          // Get pending notifications count for managers
          if (profile.role === 'team_leader' || profile.role === 'admin') {
            const { count } = await supabase
              .from('leave_requests')
              .select('*', { count: 'exact', head: true })
              .eq('status', 'pending')
            setNotifications(count || 0)
          }
        }
      }
    }
    getUser()
  }, [supabase])

  const navSections = [
    {
      title: 'Main',
      items: [
        { name: 'Dashboard', href: '/dashboard', icon: Home },
        { name: 'Calendar', href: '/calendar', icon: Calendar },
        { name: 'My Profile', href: '/profile', icon: UserCircle },
      ]
    },
    {
      title: 'Leave Management',
      items: [
        { name: 'Request Leave', href: '/leave/request', icon: ClipboardList },
        { name: 'My Requests', href: '/leave/my-requests', icon: FileText },
        { name: 'Sick Notes', href: '/sick-notes', icon: Upload },
        { 
          name: 'Team Requests', 
          href: '/leave/team-requests', 
          icon: Users,
          roles: ['team_leader', 'admin'],
          badge: notifications 
        },
      ]
    },
    {
      title: 'Administration',
      roles: ['admin', 'team_leader', 'accountant'],
      items: [
        { name: 'Teams', href: '/admin/teams', icon: Briefcase, roles: ['admin'] },
        { name: 'Users', href: '/admin/users', icon: Users, roles: ['admin'] },
        { name: 'Reports', href: '/reports', icon: BarChart3, roles: ['admin', 'accountant', 'team_leader'] },
        { name: 'Settings', href: '/settings', icon: Settings, roles: ['admin'] },
      ]
    }
  ]

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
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
        <Link href="/dashboard" className="flex items-center gap-3">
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
                {section.items.map((item) => {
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
                    >
                      <Icon className="w-5 h-5 flex-shrink-0" />
                      {!isCollapsed && (
                        <>
                          <span>{item.name}</span>
                          {item.badge ? (
                            <span className="ml-auto px-2 py-0.5 text-xs bg-red-500 text-white rounded-full">
                              {item.badge}
                            </span>
                          ) : null}
                        </>
                      )}
                      {isCollapsed && item.badge ? (
                        <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full"></span>
                      ) : null}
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