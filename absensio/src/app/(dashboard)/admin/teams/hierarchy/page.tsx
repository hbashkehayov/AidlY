'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { DashboardLayout } from '@/components/layout/dashboard-layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ArrowLeft, Users, Crown, User } from 'lucide-react'
import type { TeamWithMembers } from '@/types/api'

interface TeamMember {
  id: string
  full_name: string
  email: string
  role: string
  annual_leave_days: number
  used_leave_days: number
}

export default function TeamHierarchyPage() {
  const [teams, setTeams] = useState<TeamWithMembers[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchTeams()
  }, [])

  const fetchTeams = async () => {
    try {
      const response = await fetch('/api/teams?include_members=true&include_stats=true')
      const result = await response.json()
      
      if (response.ok) {
        setTeams(result.data || [])
      } else {
        console.error('Failed to fetch teams:', result.error)
      }
    } catch (error) {
      console.error('Error fetching teams:', error)
    } finally {
      setLoading(false)
    }
  }

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-800'
      case 'team_leader': return 'bg-blue-100 text-blue-800'
      case 'accountant': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'admin': return Crown
      case 'team_leader': return Users
      default: return User
    }
  }

  if (loading) {
    return (
      <DashboardLayout allowedRoles={['admin']}>
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading team hierarchy...</p>
          </div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout allowedRoles={['admin']}>
      <div className="container mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Link href="/admin/teams">
            <Button variant="outline" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Teams
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Team Hierarchy</h1>
            <p className="text-gray-600 mt-1">Organizational structure and team relationships</p>
          </div>
        </div>

        {/* Organization Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-2xl font-bold text-blue-600">{teams.length}</div>
              <div className="text-sm text-gray-600">Total Teams</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-2xl font-bold text-green-600">
                {teams.reduce((sum, team) => sum + (team.members?.length || 0), 0)}
              </div>
              <div className="text-sm text-gray-600">Total Members</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-2xl font-bold text-purple-600">
                {teams.filter(team => team.team_leader_id).length}
              </div>
              <div className="text-sm text-gray-600">Teams with Leaders</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-2xl font-bold text-orange-600">
                {Math.round(
                  teams.reduce((sum, team) => {
                    const stats = (team as any).stats
                    return sum + (stats?.current_on_leave || 0)
                  }, 0)
                )}
              </div>
              <div className="text-sm text-gray-600">Currently on Leave</div>
            </CardContent>
          </Card>
        </div>

        {/* Team Hierarchy */}
        <div className="space-y-8">
          {teams.map((team) => (
            <Card key={team.id} className="overflow-hidden">
              <CardHeader className="bg-gray-50 border-b">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-xl flex items-center gap-2">
                      <Users className="w-5 h-5 text-blue-600" />
                      {team.name}
                    </CardTitle>
                    {team.description && (
                      <p className="text-gray-600 mt-1">{team.description}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <Badge variant="secondary">
                      {team.members?.length || 0} members
                    </Badge>
                    <div className="text-sm text-gray-600 mt-1">
                      Max {team.max_on_leave} on leave
                    </div>
                  </div>
                </div>

                {/* Team Leader Section */}
                {team.team_leader ? (
                  <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center">
                        <Crown className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">
                          {team.team_leader.full_name}
                        </p>
                        <p className="text-sm text-gray-600">Team Leader</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 p-4 bg-gray-100 rounded-lg">
                    <p className="text-gray-600 text-center">
                      <Crown className="w-4 h-4 inline mr-2" />
                      No team leader assigned
                    </p>
                  </div>
                )}
              </CardHeader>

              <CardContent className="p-0">
                {!team.members || team.members.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">
                    <Users className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                    <p>No team members</p>
                  </div>
                ) : (
                  <div className="p-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {team.members
                        .filter(member => member.id !== team.team_leader_id) // Don't show leader again
                        .map((member) => {
                          const RoleIcon = getRoleIcon(member.role)
                          const availableDays = member.annual_leave_days - member.used_leave_days
                          
                          return (
                            <div key={member.id} className="flex items-center gap-3 p-3 border rounded-lg">
                              <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center">
                                <RoleIcon className="w-4 h-4 text-gray-600" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-gray-900 truncate">
                                  {member.full_name}
                                </p>
                                <div className="flex items-center gap-2 mt-1">
                                  <Badge 
                                    className={`text-xs ${getRoleBadgeColor(member.role)}`}
                                  >
                                    {member.role.replace('_', ' ')}
                                  </Badge>
                                  <span className="text-xs text-gray-600">
                                    {availableDays}/{member.annual_leave_days} days
                                  </span>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}

          {teams.length === 0 && (
            <div className="text-center py-12">
              <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500 text-lg mb-4">No teams found</p>
              <Link href="/admin/teams">
                <Button>Go to Team Management</Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  )
}