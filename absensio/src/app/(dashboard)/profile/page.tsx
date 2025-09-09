'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { PageLoader } from '@/components/ui/page-loader'
import { createClient } from '@/lib/supabase/client'
import { 
  User2, 
  Mail, 
  Shield, 
  Users, 
  Calendar, 
  Clock, 
  FileText, 
  Upload, 
  BarChart3,
  Edit3,
  ChevronRight,
  CalendarDays,
  TrendingUp,
  Award
} from 'lucide-react'


interface UserProfile {
  id: string
  email: string
  full_name?: string
  role: 'admin' | 'employee' | 'team_leader' | 'accountant'
  teamId?: string | null
  teamName?: string
  annualLeaveDays: number
  usedLeaveDays: number
  metadata?: Record<string, any>
  created_at?: string
}

interface TeamData {
  id: string
  name: string
  description?: string
  team_leader_id?: string
}

export default function ProfilePage() {
  const router = useRouter()
  const { getCurrentUser } = useAppCache()
  const [userData, setUserData] = useState<any>(null)
  const [teamData, setTeamData] = useState<TeamData | null>(null)
  const [loading, setLoading] = useState(true)
  const supabase = createClient()
  const user = getCurrentUser()

  useEffect(() => {
    async function loadUserData() {
      if (!user) return

      try {
        // First, fetch the user's profile
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single()

        if (profile && !profileError) {
          // If user has a team_id, fetch the team separately
          let teamInfo = null
          const profileData = profile as any
          if (profileData.team_id) {
            const { data: team, error: teamError } = await supabase
              .from('teams')
              .select('*')
              .eq('id', profileData.team_id)
              .single()
            
            if (team && !teamError) {
              teamInfo = team
              console.log('Team data fetched:', team) // Debug log
            } else {
              console.log('Team fetch error:', teamError)
            }
          }

          console.log('Profile data fetched:', profile) // Debug log
          setUserData({
            ...user,
            ...profileData,
            teamName: (teamInfo as any)?.name || null
          })
          setTeamData(teamInfo as TeamData | null)
        } else {
          console.log('Profile fetch error:', profileError) // Debug log
          setUserData(user)
        }
      } catch (error) {
        console.error('Error loading user data:', error)
        setUserData(user)
      } finally {
        setLoading(false)
      }
    }

    loadUserData()
  }, [user, supabase])

  if (!user || loading) {
    return <PageLoader text="Loading profile..." />
  }

  const displayUser = userData || user

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin': 
        return { variant: 'destructive' as const, icon: Shield, color: 'text-red-600' }
      case 'team_leader': 
        return { variant: 'default' as const, icon: Users, color: 'text-blue-600' }
      case 'accountant': 
        return { variant: 'secondary' as const, icon: BarChart3, color: 'text-green-600' }
      default: 
        return { variant: 'outline' as const, icon: User2, color: 'text-gray-600' }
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

  const availableDays = (displayUser.annual_leave_days || 0) - (displayUser.used_leave_days || 0)
  const usagePercentage = Math.round(((displayUser.used_leave_days || 0) / (displayUser.annual_leave_days || 1)) * 100)
  const joinedDate = displayUser.created_at ? new Date(displayUser.created_at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }) : 'N/A'

  const roleBadge = getRoleBadge(displayUser.role)
  const RoleIcon = roleBadge.icon

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/30">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-800 text-white">
        <div className="absolute inset-0 bg-black/10"></div>
        <div className="relative px-6 py-12">
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center space-x-6">
              {/* Profile Avatar */}
              <div className="relative">
                <div className="w-20 h-20 bg-white/20 backdrop-blur-sm border border-white/30 rounded-full flex items-center justify-center shadow-2xl">
                  <span className="text-white font-bold text-2xl">
                    {(displayUser.full_name || displayUser.email).charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="absolute -bottom-2 -right-2 p-1 bg-white rounded-full shadow-lg">
                  <RoleIcon className={`w-5 h-5 ${roleBadge.color}`} />
                </div>
              </div>
              
              {/* Profile Info */}
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-3xl font-bold">
                    {displayUser.full_name || 'Welcome'}
                  </h1>
                  <Badge variant={roleBadge.variant} className="text-xs">
                    <RoleIcon className="w-3 h-3 mr-1" />
                    {getRoleLabel(displayUser.role)}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-blue-100">
                  <Mail className="w-4 h-4" />
                  <span className="text-lg">{displayUser.email}</span>
                </div>
                {teamData && (
                  <div className="flex items-center gap-2 text-blue-100 mt-1">
                    <Users className="w-4 h-4" />
                    <span>{teamData.name}</span>
                  </div>
                )}
              </div>

              {/* Quick Stats */}
              <div className="hidden md:flex items-center gap-6">
                <div className="text-center">
                  <div className="text-2xl font-bold">{availableDays}</div>
                  <div className="text-xs text-blue-200">Available Days</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold">{usagePercentage}%</div>
                  <div className="text-xs text-blue-200">Usage</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-6 -mt-6 pb-12">
        <div className="max-w-4xl mx-auto space-y-10">
          {/* Leave Balance Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Annual Allowance */}
            <Card className="border border-gray-200 shadow-sm bg-white">
              <CardContent className="p-8">
                <div className="text-center space-y-3">
                  <div className="p-4 bg-gray-100 rounded-full w-fit mx-auto">
                    <Award className="w-8 h-8 text-gray-600" />
                  </div>
                  <div>
                    <div className="text-3xl font-bold text-gray-900">
                      {displayUser.annual_leave_days || 0}
                    </div>
                    <div className="text-sm text-gray-600 font-medium">Annual Allowance</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Used Days */}
            <Card className="border border-gray-200 shadow-sm bg-white">
              <CardContent className="p-8">
                <div className="text-center space-y-3">
                  <div className="p-4 bg-gray-100 rounded-full w-fit mx-auto">
                    <Clock className="w-8 h-8 text-gray-600" />
                  </div>
                  <div>
                    <div className="text-3xl font-bold text-gray-900">
                      {displayUser.used_leave_days || 0}
                    </div>
                    <div className="text-sm text-gray-600 font-medium">Days Used</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Available Days */}
            <Card className="border border-blue-200 shadow-sm bg-blue-50/30">
              <CardContent className="p-8">
                <div className="text-center space-y-3">
                  <div className="p-4 bg-blue-100 rounded-full w-fit mx-auto">
                    <CalendarDays className="w-8 h-8 text-blue-600" />
                  </div>
                  <div>
                    <div className="text-3xl font-bold text-blue-700">
                      {availableDays}
                    </div>
                    <div className="text-sm text-blue-600 font-medium">Available Days</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Usage Progress */}
          <Card className="border border-gray-200 shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-gray-600" />
                    Leave Usage Overview
                  </CardTitle>
                  <CardDescription>Track your leave consumption throughout the year</CardDescription>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold text-gray-900">{usagePercentage}%</div>
                  <div className="text-sm text-gray-500">of allowance used</div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div 
                    className="bg-gray-900 h-3 rounded-full transition-all duration-700"
                    style={{ width: `${Math.min(usagePercentage, 100)}%` }}
                  ></div>
                </div>
                <div className="flex justify-between text-sm text-gray-600">
                  <span>0 days</span>
                  <span>{displayUser.annual_leave_days || 0} days</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Profile Details & Quick Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Profile Details */}
            <Card className="lg:col-span-2 border border-gray-200 shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User2 className="w-5 h-5 text-gray-600" />
                  Personal Information
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <User2 className="w-4 h-4 text-gray-500" />
                      <div>
                        <div className="text-xs text-gray-500 font-medium uppercase tracking-wide">Full Name</div>
                        <div className="text-sm font-medium">{displayUser.full_name || 'Not set'}</div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <Mail className="w-4 h-4 text-gray-500" />
                      <div>
                        <div className="text-xs text-gray-500 font-medium uppercase tracking-wide">Email</div>
                        <div className="text-sm font-medium">{displayUser.email}</div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <Shield className="w-4 h-4 text-gray-500" />
                      <div>
                        <div className="text-xs text-gray-500 font-medium uppercase tracking-wide">Role</div>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant={roleBadge.variant} className="text-xs">
                            <RoleIcon className="w-3 h-3 mr-1" />
                            {getRoleLabel(displayUser.role)}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <Users className="w-4 h-4 text-gray-500" />
                      <div>
                        <div className="text-xs text-gray-500 font-medium uppercase tracking-wide">Team</div>
                        <div className="text-sm font-medium">
                          {teamData ? (
                            <div>
                              <div>{teamData.name}</div>
                              {teamData.description && (
                                <div className="text-xs text-gray-500">{teamData.description}</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-500">No team assigned</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="mt-6 pt-6 border-t border-gray-100">
                  <div className="flex items-center gap-3 text-sm text-gray-500">
                    <Clock className="w-4 h-4" />
                    <span>Member since {joinedDate}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Quick Actions */}
            <Card className="border border-gray-200 shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-gray-600" />
                  Quick Actions
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <Button 
                    className="w-full justify-between group hover:bg-gray-50"
                    variant="outline"
                    onClick={() => router.push('/leave/request')}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-gray-200 transition-colors">
                        <FileText className="w-4 h-4 text-gray-600" />
                      </div>
                      <div className="text-left">
                        <div className="font-medium text-sm">Request Leave</div>
                        <div className="text-xs text-gray-500">Submit new request</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Button>
                  
                  <Button 
                    className="w-full justify-between group hover:bg-gray-50"
                    variant="outline"
                    onClick={() => router.push('/leave/my-requests')}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-gray-200 transition-colors">
                        <Calendar className="w-4 h-4 text-gray-600" />
                      </div>
                      <div className="text-left">
                        <div className="font-medium text-sm">My Requests</div>
                        <div className="text-xs text-gray-500">View history</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Button>
                  
                  <Button 
                    className="w-full justify-between group hover:bg-gray-50"
                    variant="outline"
                    onClick={() => router.push('/sick-notes')}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-gray-200 transition-colors">
                        <Upload className="w-4 h-4 text-gray-600" />
                      </div>
                      <div className="text-left">
                        <div className="font-medium text-sm">Sick Notes</div>
                        <div className="text-xs text-gray-500">Upload documents</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Button>
                  
                  <Button 
                    className="w-full justify-between group hover:bg-gray-50"
                    variant="outline"
                    onClick={() => router.push('/calendar')}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-gray-100 rounded-lg group-hover:bg-gray-200 transition-colors">
                        <CalendarDays className="w-4 h-4 text-gray-600" />
                      </div>
                      <div className="text-left">
                        <div className="font-medium text-sm">Calendar</div>
                        <div className="text-xs text-gray-500">View schedule</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}