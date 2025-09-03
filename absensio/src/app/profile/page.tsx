'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DashboardLayout } from '@/components/layout/dashboard-layout'

// Create Badge component
function BadgeComponent({ children, variant = "default", className = "" }: { 
  children: React.ReactNode, 
  variant?: "default" | "secondary" | "destructive" | "outline",
  className?: string 
}) {
  const baseClasses = "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
  const variants = {
    default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
    secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
    destructive: "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
    outline: "text-foreground"
  }
  
  return (
    <div className={`${baseClasses} ${variants[variant]} ${className}`}>
      {children}
    </div>
  )
}

interface UserProfile {
  id: string
  email: string
  role: 'admin' | 'employee' | 'team_leader' | 'accountant'
  teamId?: string | null
  annualLeaveDays: number
  usedLeaveDays: number
  metadata?: Record<string, any>
}

export default function ProfilePage() {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function getProfile() {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        
        if (!authUser) {
          router.push('/login')
          return
        }

        // Fetch user profile
        const { data: profile } = await supabase
          .from('profiles')
          .select('role, team_id, annual_leave_days, used_leave_days, metadata, full_name')
          .eq('id', authUser.id)
          .single() as { data: any }

        if (profile) {
          setUser({
            id: authUser.id,
            email: authUser.email!,
            role: profile.role || 'employee',
            teamId: profile.team_id || null,
            annualLeaveDays: profile.annual_leave_days || 20,
            usedLeaveDays: profile.used_leave_days || 0,
            metadata: profile.metadata || {}
          })
        }
      } catch (error) {
        console.error('Error fetching profile:', error)
        router.push('/login')
      } finally {
        setLoading(false)
      }
    }

    getProfile()
  }, [router, supabase])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading profile...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return null
  }

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-800 border-red-200'
      case 'team_leader': return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'accountant': return 'bg-green-100 text-green-800 border-green-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'admin': return 'Administrator'
      case 'team_leader': return 'Team Leader'
      case 'accountant': return 'Accountant'
      case 'employee': return 'Employee'
      default: return role
    }
  }

  const availableDays = user.annualLeaveDays - user.usedLeaveDays

  return (
    <DashboardLayout>
      <div className="min-h-screen bg-gray-50">
        {/* Header */}
        <div className="bg-white shadow-sm">
          <div className="max-w-4xl mx-auto px-4 py-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Profile</h1>
              <p className="text-gray-600">Manage your account information</p>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
          {/* Profile Information */}
          <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                <span className="text-blue-600 font-semibold text-lg">
                  {user.email.charAt(0).toUpperCase()}
                </span>
              </div>
              <div>
                <div className="text-xl">Personal Information</div>
                <div className="text-sm text-gray-600 font-normal">
                  {user.email}
                </div>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-gray-700">Email</label>
                <div className="mt-1 text-sm text-gray-900">{user.email}</div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Role</label>
                <div className="mt-1">
                  <BadgeComponent className={getRoleColor(user.role)}>
                    {getRoleLabel(user.role)}
                  </BadgeComponent>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">User ID</label>
                <div className="mt-1 text-sm text-gray-500 font-mono">{user.id}</div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Team</label>
                <div className="mt-1 text-sm text-gray-900">
                  {user.teamId ? `Team ${user.teamId.slice(0, 8)}...` : 'No team assigned'}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Leave Balance */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Leave Balance</CardTitle>
            <CardDescription>
              Your annual leave allowance and usage
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="text-center p-4 bg-blue-50 rounded-lg">
                <div className="text-2xl font-bold text-blue-600">{user.annualLeaveDays}</div>
                <div className="text-sm text-blue-800">Annual Days</div>
              </div>
              <div className="text-center p-4 bg-red-50 rounded-lg">
                <div className="text-2xl font-bold text-red-600">{user.usedLeaveDays}</div>
                <div className="text-sm text-red-800">Used Days</div>
              </div>
              <div className="text-center p-4 bg-green-50 rounded-lg">
                <div className="text-2xl font-bold text-green-600">{availableDays}</div>
                <div className="text-sm text-green-800">Available Days</div>
              </div>
            </div>
            
            {/* Progress bar */}
            <div className="mt-6">
              <div className="flex justify-between text-sm text-gray-600 mb-2">
                <span>Leave Usage</span>
                <span>{Math.round((user.usedLeaveDays / user.annualLeaveDays) * 100)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min((user.usedLeaveDays / user.annualLeaveDays) * 100, 100)}%` }}
                ></div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Quick Actions</CardTitle>
            <CardDescription>
              Common tasks and navigation
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Button 
                className="h-auto p-4 justify-start"
                variant="outline"
                onClick={() => router.push('/leave/request')}
              >
                <div className="text-left">
                  <div className="font-medium">Request Leave</div>
                  <div className="text-sm text-gray-600">Submit new leave request</div>
                </div>
              </Button>
              
              <Button 
                className="h-auto p-4 justify-start"
                variant="outline"
                onClick={() => router.push('/leave/my-requests')}
              >
                <div className="text-left">
                  <div className="font-medium">My Requests</div>
                  <div className="text-sm text-gray-600">View request history</div>
                </div>
              </Button>
              
              <Button 
                className="h-auto p-4 justify-start"
                variant="outline"
                onClick={() => router.push('/calendar')}
              >
                <div className="text-left">
                  <div className="font-medium">Calendar</div>
                  <div className="text-sm text-gray-600">View team calendar</div>
                </div>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
    </DashboardLayout>
  )
}