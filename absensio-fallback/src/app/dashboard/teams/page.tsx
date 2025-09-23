'use client'

import { useState, useEffect } from 'react'
import { Plus, Edit, Trash2, Users, UserPlus, UserMinus, Crown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getAvatarUrl } from '@/lib/utils'
import Link from 'next/link'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { type Team, type User } from '@/lib/types'

interface TeamWithMembers extends Team {
  members: User[]
  leader?: User
}

export default function TeamsPage() {
  const [teams, setTeams] = useState<TeamWithMembers[]>([])
  const [allUsers, setAllUsers] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Dialog states
  const [showCreateTeam, setShowCreateTeam] = useState(false)
  const [showEditTeam, setShowEditTeam] = useState(false)
  const [showDeleteTeam, setShowDeleteTeam] = useState(false)
  const [showManageMembers, setShowManageMembers] = useState(false)

  // Form states
  const [teamName, setTeamName] = useState('')
  const [teamDescription, setTeamDescription] = useState('')
  const [selectedTeamLeader, setSelectedTeamLeader] = useState<string>('')

  // Current selections
  const [currentTeam, setCurrentTeam] = useState<TeamWithMembers | null>(null)

  // Loading states
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const supabase = createClient()

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setIsLoading(true)
    try {
      // Load all teams with their leaders
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('*')
        .order('name')

      if (teamsError) {
        toast.error('Failed to load teams')
        return
      }

      // Load all users
      const { data: usersData, error: usersError } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, team_id, avatar_url, created_at, updated_at')
        .order('full_name')

      if (usersError) {
        toast.error('Failed to load users')
        return
      }

      setAllUsers(usersData || [])

      // Build teams with members and leaders
      const teamsWithMembers: TeamWithMembers[] = (teamsData || []).map(team => {
        const members = (usersData || []).filter(user => user.team_id === team.id)
        const leader = (usersData || []).find(user => user.id === team.team_leader_id)

        return {
          ...team,
          members,
          leader
        }
      })

      setTeams(teamsWithMembers)
    } catch (error) {
      toast.error('Failed to load data')
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateTeam = async () => {
    if (!teamName.trim()) {
      toast.error('Team name is required')
      return
    }

    setIsSubmitting(true)
    try {
      const { error } = await supabase
        .from('teams')
        .insert({
          name: teamName.trim(),
          description: teamDescription.trim() || null,
          team_leader_id: selectedTeamLeader === 'none' ? null : selectedTeamLeader || null
        })
        .select()
        .single()

      if (error) {
        toast.error('Failed to create team')
        return
      }

      toast.success('Team created successfully')
      await loadData()
      resetForm()
      setShowCreateTeam(false)
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEditTeam = async () => {
    if (!currentTeam || !teamName.trim()) {
      toast.error('Team name is required')
      return
    }

    setIsSubmitting(true)
    try {
      const { error } = await supabase
        .from('teams')
        .update({
          name: teamName.trim(),
          description: teamDescription.trim() || null,
          team_leader_id: selectedTeamLeader === 'none' ? null : selectedTeamLeader || null
        })
        .eq('id', currentTeam.id)

      if (error) {
        toast.error('Failed to update team')
        return
      }

      toast.success('Team updated successfully')
      await loadData()
      resetForm()
      setShowEditTeam(false)
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteTeam = async () => {
    if (!currentTeam) return

    setIsDeleting(true)
    try {
      // First, remove team assignments from all members
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ team_id: null })
        .eq('team_id', currentTeam.id)

      if (updateError) {
        toast.error('Failed to remove team members')
        return
      }

      // Then delete the team
      const { error: deleteError } = await supabase
        .from('teams')
        .delete()
        .eq('id', currentTeam.id)

      if (deleteError) {
        toast.error('Failed to delete team')
        return
      }

      toast.success('Team deleted successfully')
      await loadData()
      setShowDeleteTeam(false)
      setCurrentTeam(null)
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsDeleting(false)
    }
  }

  const handleAddUserToTeam = async (userId: string, teamId: string) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ team_id: teamId })
        .eq('id', userId)

      if (error) {
        toast.error('Failed to add user to team')
        return
      }

      toast.success('User added to team')
      await loadData()
    } catch (error) {
      toast.error('An unexpected error occurred')
    }
  }

  const handleRemoveUserFromTeam = async (userId: string) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ team_id: null })
        .eq('id', userId)

      if (error) {
        toast.error('Failed to remove user from team')
        return
      }

      toast.success('User removed from team')
      await loadData()
    } catch (error) {
      toast.error('An unexpected error occurred')
    }
  }

  const handleMakeTeamLeader = async (userId: string, teamId: string) => {
    try {
      const { error } = await supabase
        .from('teams')
        .update({ team_leader_id: userId })
        .eq('id', teamId)

      if (error) {
        toast.error('Failed to assign team leader')
        return
      }

      toast.success('Team leader assigned successfully')
      await loadData()
    } catch (error) {
      toast.error('An unexpected error occurred')
    }
  }

  const resetForm = () => {
    setTeamName('')
    setTeamDescription('')
    setSelectedTeamLeader('none')
    setCurrentTeam(null)
  }

  const openEditDialog = (team: TeamWithMembers) => {
    setCurrentTeam(team)
    setTeamName(team.name)
    setTeamDescription(team.description || '')
    setSelectedTeamLeader(team.team_leader_id || 'none')
    setShowEditTeam(true)
  }

  const openDeleteDialog = (team: TeamWithMembers) => {
    setCurrentTeam(team)
    setShowDeleteTeam(true)
  }

  const openManageMembersDialog = (team: TeamWithMembers) => {
    setCurrentTeam(team)
    setShowManageMembers(true)
  }

  const getUnassignedUsers = () => {
    return allUsers.filter(user => !user.team_id)
  }

  const getAvailableLeaders = (teamId?: string) => {
    if (teamId) {
      // For existing teams, include current team members
      const team = teams.find(t => t.id === teamId)
      return team ? team.members : []
    }
    // For new teams, include all users
    return allUsers
  }

  if (isLoading) {
    return <div className="p-6">Loading...</div>
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Team Management</h1>
          <p className="text-muted-foreground">
            Manage teams, assign members, and designate team leaders
          </p>
        </div>
        <Button onClick={() => setShowCreateTeam(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Create Team
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {teams.map(team => (
          <Card key={team.id} className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-5 w-5" />
                    {team.name}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {team.description || 'No description'}
                  </CardDescription>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openEditDialog(team)}
                    title="Edit team"
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openDeleteDialog(team)}
                    title="Delete team"
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Team Leader */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Crown className="h-4 w-4 text-yellow-600" />
                  <span className="text-sm font-medium">Team Leader</span>
                </div>
                {team.leader ? (
                  <Link href={`/dashboard/profile/${team.leader.id}`}>
                    <Badge variant="outline" className="bg-yellow-50 border-yellow-200 text-yellow-800 hover:bg-yellow-100 cursor-pointer transition-colors">
                      {team.leader.full_name}
                    </Badge>
                  </Link>
                ) : (
                  <Badge variant="outline" className="bg-gray-50 border-gray-200 text-gray-600">
                    No leader assigned
                  </Badge>
                )}
              </div>

              {/* Members */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">
                    Members ({team.members.length})
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openManageMembersDialog(team)}
                    className="gap-1"
                  >
                    <UserPlus className="h-3 w-3" />
                    Manage
                  </Button>
                </div>
                <div className="space-y-2">
                  {team.members.slice(0, 3).map(member => (
                    <Link
                      key={member.id}
                      href={`/dashboard/profile/${member.id}`}
                      className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
                    >
                      <Avatar className="h-6 w-6">
                        <AvatarImage
                          src={getAvatarUrl(member.avatar_url, member.email)}
                          alt={member.full_name}
                        />
                        <AvatarFallback className="text-xs bg-gradient-to-br from-green-400 to-green-600 text-white">
                          {member.full_name?.charAt(0).toUpperCase() || 'U'}
                        </AvatarFallback>
                      </Avatar>
                      <span>{member.full_name}</span>
                      {member.role === 'team_lead' || member.role === 'team_leader' ? (
                        <Crown className="h-3 w-3 text-yellow-600" />
                      ) : null}
                    </Link>
                  ))}
                  {team.members.length > 3 && (
                    <div className="text-xs text-muted-foreground ml-8">
                      +{team.members.length - 3} more...
                    </div>
                  )}
                </div>
              </div>

            </CardContent>
          </Card>
        ))}

        {teams.length === 0 && (
          <Card className="col-span-full">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <Users className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No teams yet</h3>
              <p className="text-muted-foreground mb-4">
                Create your first team to start organizing your company
              </p>
              <Button onClick={() => setShowCreateTeam(true)} className="gap-2">
                <Plus className="h-4 w-4" />
                Create Team
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Create Team Dialog */}
      <Dialog open={showCreateTeam} onOpenChange={setShowCreateTeam}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Create New Team</DialogTitle>
            <DialogDescription>
              Create a new team and assign a team leader
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="team-name">Team Name *</Label>
              <Input
                id="team-name"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g., Development Team"
                disabled={isSubmitting}
              />
            </div>
            <div>
              <Label htmlFor="team-description">Description</Label>
              <Textarea
                id="team-description"
                value={teamDescription}
                onChange={(e) => setTeamDescription(e.target.value)}
                placeholder="Brief description of the team..."
                disabled={isSubmitting}
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="team-leader">Team Leader</Label>
              <Select
                value={selectedTeamLeader}
                onValueChange={setSelectedTeamLeader}
                disabled={isSubmitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a team leader" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No leader (assign later)</SelectItem>
                  {getAvailableLeaders().map(user => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.full_name} ({user.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 pt-4">
              <Button onClick={handleCreateTeam} disabled={isSubmitting} className="flex-1">
                {isSubmitting ? 'Creating...' : 'Create Team'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setShowCreateTeam(false)
                  resetForm()
                }}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Team Dialog */}
      <Dialog open={showEditTeam} onOpenChange={setShowEditTeam}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit Team</DialogTitle>
            <DialogDescription>
              Update team information and leadership
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-team-name">Team Name *</Label>
              <Input
                id="edit-team-name"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
            <div>
              <Label htmlFor="edit-team-description">Description</Label>
              <Textarea
                id="edit-team-description"
                value={teamDescription}
                onChange={(e) => setTeamDescription(e.target.value)}
                disabled={isSubmitting}
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="edit-team-leader">Team Leader</Label>
              <Select
                value={selectedTeamLeader}
                onValueChange={setSelectedTeamLeader}
                disabled={isSubmitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a team leader" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No leader</SelectItem>
                  {getAvailableLeaders(currentTeam?.id).map(user => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.full_name} ({user.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 pt-4">
              <Button onClick={handleEditTeam} disabled={isSubmitting} className="flex-1">
                {isSubmitting ? 'Updating...' : 'Update Team'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setShowEditTeam(false)
                  resetForm()
                }}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Team Dialog */}
      <Dialog open={showDeleteTeam} onOpenChange={setShowDeleteTeam}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="text-red-600">Delete Team</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this team? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {currentTeam && (
            <div className="space-y-4">
              <div className="p-4 bg-red-50 dark:bg-red-950/20 rounded-lg">
                <h4 className="font-medium text-red-900 dark:text-red-100">
                  {currentTeam.name}
                </h4>
                <p className="text-sm text-red-700 dark:text-red-300 mt-1">
                  {currentTeam.members.length} member{currentTeam.members.length !== 1 ? 's' : ''} will be removed from this team
                </p>
              </div>
              <div className="flex gap-2 pt-4">
                <Button
                  variant="destructive"
                  onClick={handleDeleteTeam}
                  disabled={isDeleting}
                  className="flex-1"
                >
                  {isDeleting ? 'Deleting...' : 'Delete Team'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowDeleteTeam(false)
                    setCurrentTeam(null)
                  }}
                  disabled={isDeleting}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Manage Members Dialog */}
      <Dialog open={showManageMembers} onOpenChange={setShowManageMembers}>
        <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage Team Members</DialogTitle>
            <DialogDescription>
              {currentTeam ? `Add or remove members from ${currentTeam.name}` : ''}
            </DialogDescription>
          </DialogHeader>
          {currentTeam && (
            <div className="space-y-6">
              {/* Current Members */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Current Members ({currentTeam.members.length})
                </h4>
                <div className="space-y-2">
                  {currentTeam.members.map(member => (
                    <div key={member.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
                      <div className="flex items-center gap-3">
                        <Link href={`/dashboard/profile/${member.id}`}>
                          <Avatar className="h-8 w-8 cursor-pointer hover:ring-2 hover:ring-primary transition-all">
                            <AvatarImage
                              src={getAvatarUrl(member.avatar_url, member.email)}
                              alt={member.full_name}
                            />
                            <AvatarFallback className="text-sm bg-gradient-to-br from-blue-400 to-blue-600 text-white">
                              {member.full_name?.charAt(0).toUpperCase() || 'U'}
                            </AvatarFallback>
                          </Avatar>
                        </Link>
                        <div>
                          <Link href={`/dashboard/profile/${member.id}`} className="font-medium hover:text-primary transition-colors">
                            {member.full_name}
                          </Link>
                          <div className="text-sm text-muted-foreground">
                            {member.email} • {member.role.replace('_', ' ')}
                          </div>
                        </div>
                        {member.id === currentTeam.team_leader_id && (
                          <Crown className="h-4 w-4 text-yellow-600" />
                        )}
                      </div>
                      <div className="flex gap-1">
                        {member.id !== currentTeam.team_leader_id && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleMakeTeamLeader(member.id, currentTeam.id)}
                            title="Make team leader"
                            className="gap-1"
                          >
                            <Crown className="h-3 w-3" />
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRemoveUserFromTeam(member.id)}
                          title="Remove from team"
                          className="text-red-600 hover:text-red-800 gap-1"
                        >
                          <UserMinus className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {currentTeam.members.length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      No members in this team yet
                    </div>
                  )}
                </div>
              </div>

              {/* Available Users */}
              {getUnassignedUsers().length > 0 && (
                <div>
                  <h4 className="font-medium mb-3 flex items-center gap-2">
                    <UserPlus className="h-4 w-4" />
                    Available Users ({getUnassignedUsers().length})
                  </h4>
                  <div className="space-y-2">
                    {getUnassignedUsers().map(user => (
                      <div key={user.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
                        <div className="flex items-center gap-3">
                          <Link href={`/dashboard/profile/${user.id}`}>
                            <Avatar className="h-8 w-8 cursor-pointer hover:ring-2 hover:ring-primary transition-all">
                              <AvatarImage
                                src={getAvatarUrl(user.avatar_url, user.email)}
                                alt={user.full_name}
                              />
                              <AvatarFallback className="text-sm bg-gradient-to-br from-gray-400 to-gray-600 text-white">
                                {user.full_name?.charAt(0).toUpperCase() || 'U'}
                              </AvatarFallback>
                            </Avatar>
                          </Link>
                          <div>
                            <Link href={`/dashboard/profile/${user.id}`} className="font-medium hover:text-primary transition-colors">
                              {user.full_name}
                            </Link>
                            <div className="text-sm text-muted-foreground">
                              {user.email} • {user.role.replace('_', ' ')}
                            </div>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleAddUserToTeam(user.id, currentTeam.id)}
                          className="gap-1"
                        >
                          <UserPlus className="h-3 w-3" />
                          Add
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowManageMembers(false)
                    setCurrentTeam(null)
                  }}
                >
                  Done
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}