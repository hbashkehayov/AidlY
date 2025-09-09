'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { DashboardLayout } from '@/components/layout/dashboard-layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectItem } from '@/components/ui/select'
import { ArrowLeft, Users, UserPlus, UserX, ArrowRight } from 'lucide-react'
import type { TeamWithMembers, Profile } from '@/types/api'

interface TeamMember extends Profile {
  available_leave_days?: number
  leave_balance_percentage?: number
}

export default function TeamDetailPage() {
  const params = useParams()
  const router = useRouter()
  const teamId = params.id as string

  const [team, setTeam] = useState<TeamWithMembers | null>(null)
  const [allUsers, setAllUsers] = useState<Profile[]>([])
  const [availableUsers, setAvailableUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddMembersDialog, setShowAddMembersDialog] = useState(false)
  const [showMoveDialog, setShowMoveDialog] = useState(false)
  const [selectedUsers, setSelectedUsers] = useState<string[]>([])
  const [memberToMove, setMemberToMove] = useState<TeamMember | null>(null)
  const [targetTeamId, setTargetTeamId] = useState('')
  const [allTeams, setAllTeams] = useState<TeamWithMembers[]>([])
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    if (teamId) {
      fetchTeam()
      fetchAllUsers()
      fetchAllTeams()
    }
  }, [teamId])

  const fetchTeam = async () => {
    try {
      const response = await fetch(`/api/teams/${teamId}?include_members=true`, {
        credentials: 'include'
      })
      const result = await response.json()
      
      if (response.ok) {
        setTeam(result.data)
      } else {
        console.error('Failed to fetch team:', result.error)
        router.push('/admin/teams')
      }
    } catch (error) {
      console.error('Error fetching team:', error)
      router.push('/admin/teams')
    } finally {
      setLoading(false)
    }
  }

  const fetchAllUsers = async () => {
    try {
      const response = await fetch('/api/users')
      const result = await response.json()
      
      if (response.ok) {
        setAllUsers(result.data || [])
      }
    } catch (error) {
      console.error('Error fetching users:', error)
    }
  }

  const fetchAllTeams = async () => {
    try {
      const response = await fetch('/api/teams')
      const result = await response.json()
      
      if (response.ok) {
        setAllTeams(result.data || [])
      }
    } catch (error) {
      console.error('Error fetching teams:', error)
    }
  }

  const getAvailableUsers = () => {
    if (!team || !allUsers) return []
    
    const teamMemberIds = new Set(team.members?.map(m => m.id) || [])
    return allUsers.filter(user => 
      !teamMemberIds.has(user.id) && 
      user.full_name?.toLowerCase().includes(searchTerm.toLowerCase())
    )
  }

  const handleAddMembers = async () => {
    if (selectedUsers.length === 0) return

    try {
      const response = await fetch(`/api/teams/${teamId}/members`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_ids: selectedUsers
        }),
      })

      if (response.ok) {
        setShowAddMembersDialog(false)
        setSelectedUsers([])
        setSearchTerm('')
        fetchTeam()
      } else {
        const result = await response.json()
        alert(`Failed to add members: ${result.error}`)
      }
    } catch (error) {
      console.error('Error adding members:', error)
      alert('Failed to add members')
    }
  }

  const handleRemoveMember = async (userId: string) => {
    if (!confirm('Are you sure you want to remove this member from the team?')) {
      return
    }

    try {
      const response = await fetch(`/api/teams/${teamId}/members`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_ids: [userId]
        }),
      })

      if (response.ok) {
        fetchTeam()
      } else {
        const result = await response.json()
        alert(`Failed to remove member: ${result.error}`)
      }
    } catch (error) {
      console.error('Error removing member:', error)
      alert('Failed to remove member')
    }
  }

  const handleMoveMember = async () => {
    if (!memberToMove || !targetTeamId) return

    try {
      const response = await fetch(`/api/teams/${teamId}/members/${memberToMove.id}/move`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target_team_id: targetTeamId
        }),
      })

      if (response.ok) {
        setShowMoveDialog(false)
        setMemberToMove(null)
        setTargetTeamId('')
        fetchTeam()
      } else {
        const result = await response.json()
        alert(`Failed to move member: ${result.error}`)
      }
    } catch (error) {
      console.error('Error moving member:', error)
      alert('Failed to move member')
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

  if (loading) {
    return (
      <DashboardLayout allowedRoles={['admin']}>
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading team details...</p>
          </div>
        </div>
      </DashboardLayout>
    )
  }

  if (!team) {
    return (
      <DashboardLayout allowedRoles={['admin']}>
        <div className="container mx-auto px-6 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">Team Not Found</h1>
            <Link href="/admin/teams">
              <Button>Back to Teams</Button>
            </Link>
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
            <h1 className="text-3xl font-bold text-gray-900">{team.name}</h1>
            {team.description && (
              <p className="text-gray-600 mt-1">{team.description}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Team Info Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                Team Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Team Leader:</span>
                  <span className="font-medium">
                    {team.team_leader?.full_name || 'No leader assigned'}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Max on Leave:</span>
                  <span className="font-medium">{team.max_on_leave}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Total Members:</span>
                  <span className="font-medium">{team.members?.length || 0}</span>
                </div>
              </div>
              
              <div className="pt-4 border-t">
                <Button 
                  onClick={() => setShowAddMembersDialog(true)}
                  className="w-full"
                >
                  <UserPlus className="w-4 h-4 mr-2" />
                  Add Members
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Team Members */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Team Members ({team.members?.length || 0})</CardTitle>
              </CardHeader>
              <CardContent>
                {!team.members || team.members.length === 0 ? (
                  <div className="text-center py-8">
                    <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <p className="text-gray-500 mb-4">No members in this team yet</p>
                    <Button onClick={() => setShowAddMembersDialog(true)}>
                      Add First Member
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {team.members.map((member) => (
                      <div key={member.id} className="flex items-center justify-between p-4 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                            <span className="text-blue-600 font-semibold text-sm">
                              {member.full_name?.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">{member.full_name}</p>
                            <p className="text-sm text-gray-600">{member.email}</p>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-3">
                          <Badge className={getRoleBadgeColor(member.role)}>
                            {member.role.replace('_', ' ')}
                          </Badge>
                          
                          <div className="text-right text-sm">
                            <div className="text-gray-900 font-medium">
                              {member.annual_leave_days - member.used_leave_days}/{member.annual_leave_days} days
                            </div>
                            <div className="text-gray-600">available</div>
                          </div>

                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setMemberToMove(member as TeamMember)
                                setShowMoveDialog(true)
                              }}
                            >
                              <ArrowRight className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => handleRemoveMember(member.id)}
                            >
                              <UserX className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Add Members Dialog */}
        <Dialog open={showAddMembersDialog} onOpenChange={setShowAddMembersDialog}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Add Members to {team.name}</DialogTitle>
              <DialogDescription>
                Select employees to add to this team.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <Label htmlFor="search">Search employees</Label>
                <Input
                  id="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by name..."
                />
              </div>

              <div className="max-h-64 overflow-y-auto border rounded-lg">
                {getAvailableUsers().length === 0 ? (
                  <div className="p-8 text-center text-gray-500">
                    {searchTerm ? 'No employees match your search' : 'No available employees'}
                  </div>
                ) : (
                  <div className="p-2 space-y-1">
                    {getAvailableUsers().map((user) => (
                      <label
                        key={user.id}
                        className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedUsers.includes(user.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedUsers([...selectedUsers, user.id])
                            } else {
                              setSelectedUsers(selectedUsers.filter(id => id !== user.id))
                            }
                          }}
                          className="rounded border-gray-300"
                        />
                        <div className="flex-1">
                          <p className="font-medium text-gray-900">{user.full_name}</p>
                          <p className="text-sm text-gray-600">{user.email}</p>
                        </div>
                        <Badge className={getRoleBadgeColor(user.role)}>
                          {user.role.replace('_', ' ')}
                        </Badge>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => {
                setShowAddMembersDialog(false)
                setSelectedUsers([])
                setSearchTerm('')
              }}>
                Cancel
              </Button>
              <Button 
                onClick={handleAddMembers}
                disabled={selectedUsers.length === 0}
              >
                Add {selectedUsers.length} Member{selectedUsers.length !== 1 ? 's' : ''}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Move Member Dialog */}
        <Dialog open={showMoveDialog} onOpenChange={setShowMoveDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Move Team Member</DialogTitle>
              <DialogDescription>
                Move {memberToMove?.full_name} to another team.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <Label htmlFor="target-team">Target Team</Label>
                <Select
                  id="target-team"
                  value={targetTeamId}
                  onChange={(e) => setTargetTeamId(e.target.value)}
                >
                  <SelectItem value="">Select a team</SelectItem>
                  {allTeams
                    .filter(t => t.id !== teamId)
                    .map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name} ({(team as any).members?.length || 0} members)
                      </SelectItem>
                    ))}
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => {
                setShowMoveDialog(false)
                setMemberToMove(null)
                setTargetTeamId('')
              }}>
                Cancel
              </Button>
              <Button 
                onClick={handleMoveMember}
                disabled={!targetTeamId}
              >
                Move Member
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  )
}