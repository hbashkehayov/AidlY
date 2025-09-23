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
  Menu,
  X,
  ChevronDown,
  UserCircle,
  ClipboardList,
  Upload,
  BarChart3,
  Bell
} from 'lucide-react'

interface User {
  id: string
  email: string
  role: 'admin' | 'employee' | 'team_leader' | 'accountant'
}

interface NavItem {
  name: string
  href: string
  icon: React.ElementType
  roles?: string[]
  badge?: number
}

export function Navigation() {
  const [user, setUser] = useState<User | null>(null)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const [notifications, setNotifications] = useState(0)
  const [isMobile, setIsMobile] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  // Detect screen size
  useEffect(() => {
    const checkScreenSize = () => {
      setIsMobile(window.innerWidth < 1024) // lg breakpoint is 1024px
    }
    
    checkScreenSize()
    window.addEventListener('resize', checkScreenSize)
    
    return () => window.removeEventListener('resize', checkScreenSize)
  }, [])

  useEffect(() => {
    async function getUser() {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authUser.id)
          .single() as { data: any }
        
        if (profile) {
          setUser({
            id: authUser.id,
            email: authUser.email!,
            role: profile.role
          })

          // Get pending notifications count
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

  const navItems: NavItem[] = [
    { 
      name: 'Dashboard', 
      href: '/dashboard', 
      icon: Home 
    },
    { 
      name: 'Calendar', 
      href: '/calendar', 
      icon: Calendar 
    },
    { 
      name: 'My Requests', 
      href: '/leave/my-requests', 
      icon: FileText 
    },
    { 
      name: 'Request Leave', 
      href: '/leave/request', 
      icon: ClipboardList 
    },
    { 
      name: 'Sick Notes', 
      href: '/sick-notes', 
      icon: Upload 
    },
    { 
      name: 'Team Requests', 
      href: '/leave/team-requests', 
      icon: Users,
      roles: ['team_leader', 'admin'],
      badge: notifications
    },
    { 
      name: 'Teams', 
      href: '/admin/teams', 
      icon: Users,
      roles: ['admin'] 
    },
    { 
      name: 'Users', 
      href: '/admin/users', 
      icon: UserCircle,
      roles: ['admin'] 
    },
    { 
      name: 'Reports', 
      href: '/reports', 
      icon: BarChart3,
      roles: ['admin', 'accountant', 'team_leader'] 
    },
    { 
      name: 'Settings', 
      href: '/settings', 
      icon: Settings,
      roles: ['admin'] 
    }
  ]

  const filteredNavItems = navItems.filter(item => {
    if (!item.roles) return true
    return item.roles.includes(user?.role || '')
  })

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const isActiveRoute = (href: string) => {
    return pathname === href || pathname.startsWith(href + '/')
  }

  if (!user) return null

  return (
    <>
      {/* Desktop Navigation - Only render on desktop */}
      {!isMobile && (
        <nav className="flex fixed top-0 left-0 right-0 h-16 bg-white border-b border-gray-200 z-50">
        <div className="flex items-center justify-between w-full px-6">
          {/* Logo */}
          <div className="flex items-center gap-8">
            <Link href="/dashboard" className="flex items-center gap-3">
              <Image
                src="/logo.png"
                alt="Absensio"
                width={32}
                height={32}
                className="rounded-lg"
              />
              <span className="text-xl font-bold text-gray-900">Absensio</span>
            </Link>

            {/* Main Nav */}
            <div className="flex items-center gap-1">
              {filteredNavItems.slice(0, 5).map((item) => {
                const Icon = item.icon
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={`
                      flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors
                      ${isActiveRoute(item.href) 
                        ? 'bg-blue-50 text-blue-600' 
                        : 'text-gray-700 hover:bg-gray-50'
                      }
                    `}
                  >
                    <Icon className="w-4 h-4" />
                    {item.name}
                    {item.badge ? (
                      <span className="ml-1 px-2 py-0.5 text-xs bg-red-500 text-white rounded-full">
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                )
              })}
            </div>
          </div>

          {/* Right side */}
          <div className="flex items-center gap-4">
            {/* Notifications */}
            {notifications > 0 && (
              <button className="relative p-2 text-gray-600 hover:bg-gray-50 rounded-lg">
                <Bell className="w-5 h-5" />
                <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full"></span>
              </button>
            )}

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <span className="text-blue-600 font-semibold text-sm">
                    {user.email.charAt(0).toUpperCase()}
                  </span>
                </div>
                <span className="text-sm font-medium text-gray-700">
                  {user.email.split('@')[0]}
                </span>
                <ChevronDown className="w-4 h-4 text-gray-500" />
              </button>

              {isProfileMenuOpen && (
                <>
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setIsProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-20">
                    <div className="p-4 border-b border-gray-200">
                      <p className="text-sm font-medium text-gray-900">{user.email}</p>
                      <p className="text-xs text-gray-500 capitalize mt-1">{user.role.replace('_', ' ')}</p>
                    </div>
                    
                    <div className="p-2">
                      <Link
                        href="/profile"
                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg"
                        onClick={() => setIsProfileMenuOpen(false)}
                      >
                        <UserCircle className="w-4 h-4" />
                        Profile
                      </Link>
                      
                      {filteredNavItems.slice(5).map((item) => {
                        const Icon = item.icon
                        return (
                          <Link
                            key={item.name}
                            href={item.href}
                            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg"
                            onClick={() => setIsProfileMenuOpen(false)}
                          >
                            <Icon className="w-4 h-4" />
                            {item.name}
                          </Link>
                        )
                      })}
                      
                      <button
                        onClick={handleSignOut}
                        className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg mt-2"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>
      )}

      {/* Mobile Navigation - Only render on mobile */}
      {isMobile && (
        <nav className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-gray-200 z-50">
        <div className="flex items-center justify-between h-full px-4">
          <Link href="/dashboard" className="flex items-center gap-2">
            <Image
              src="/logo.png"
              alt="Absensio"
              width={28}
              height={28}
              className="rounded-lg"
            />
            <span className="text-lg font-bold text-gray-900">Absensio</span>
          </Link>

          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Menu */}
        {isMobileMenuOpen && (
          <>
            <div 
              className="fixed inset-0 bg-black bg-opacity-50 z-40" 
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <div className="fixed top-16 left-0 right-0 bottom-0 bg-white z-40 overflow-y-auto">
              <div className="p-4">
                {/* User Info */}
                <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm font-medium text-gray-900">{user.email}</p>
                  <p className="text-xs text-gray-500 capitalize mt-1">{user.role.replace('_', ' ')}</p>
                </div>

                {/* Nav Items */}
                <div className="space-y-1">
                  {filteredNavItems.map((item) => {
                    const Icon = item.icon
                    return (
                      <Link
                        key={item.name}
                        href={item.href}
                        className={`
                          flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium
                          ${isActiveRoute(item.href)
                            ? 'bg-blue-50 text-blue-600'
                            : 'text-gray-700 hover:bg-gray-50'
                          }
                        `}
                        onClick={() => setIsMobileMenuOpen(false)}
                      >
                        <Icon className="w-5 h-5" />
                        {item.name}
                        {item.badge ? (
                          <span className="ml-auto px-2 py-0.5 text-xs bg-red-500 text-white rounded-full">
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    )
                  })}
                  
                  <Link
                    href="/profile"
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    <UserCircle className="w-5 h-5" />
                    Profile
                  </Link>

                  <button
                    onClick={handleSignOut}
                    className="flex items-center gap-3 w-full px-4 py-3 text-left rounded-lg text-sm font-medium text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="w-5 h-5" />
                    Sign Out
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </nav>
      )}

      {/* Spacer for fixed navigation */}
      <div className="h-16" />
    </>
  )
}