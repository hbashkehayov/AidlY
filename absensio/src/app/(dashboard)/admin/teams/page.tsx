'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { DashboardLayout } from '@/components/layout/dashboard-layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectItem } from '@/components/ui/select'
import type { TeamWithMembers, Profile } from '@/types/api'

interface TeamFormData {
  name: string
  description: string
  team_leader_id: string
  max_on_leave: number
}

export default function AdminTeamsPage() {
  const [teams, setTeams] = useState<TeamWithMembers[]>([])
  const [teamLeaders, setTeamLeaders] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [editingTeam, setEditingTeam] = useState<TeamWithMembers | null>(null)
  const [formData, setFormData] = useState<TeamFormData>({
    name: '',
    description: '',
    team_leader_id: '',
    max_on_leave: 2
  })
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [searchTerm, setSearchTerm] = useState('')
  const [filterBy, setFilterBy] = useState<'all' | 'with_leader' | 'without_leader'>('all')

  useEffect(() => {
    fetchTeams()
    fetchTeamLeaders()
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

  const fetchTeamLeaders = async () => {
    try {
      // Fetch team leaders and admins separately then combine
      const [teamLeadersResponse, adminsResponse] = await Promise.all([
        fetch('/api/users?role=team_leader'),
        fetch('/api/users?role=admin')
      ])
      
      const teamLeadersResult = await teamLeadersResponse.json()
      const adminsResult = await adminsResponse.json()
      
      if (teamLeadersResponse.ok && adminsResponse.ok) {
        const combined = [
          ...(teamLeadersResult.data || []),
          ...(adminsResult.data || [])
        ]
        // Remove duplicates based on id
        const unique = combined.filter((user, index, self) => 
          index === self.findIndex((u) => u.id === user.id)
        )
        setTeamLeaders(unique)
      } else {
        console.error('Failed to fetch team leaders')
      }
    } catch (error) {
      console.error('Error fetching team leaders:', error)
    }
  }

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {}
    
    if (!formData.name.trim()) {
      errors.name = 'Team name is required'
    }
    
    if (formData.max_on_leave < 1 || formData.max_on_leave > 50) {
      errors.max_on_leave = 'Max on leave must be between 1 and 50'
    }

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      team_leader_id: '',
      max_on_leave: 2
    })
    setFormErrors({})
  }

  const handleCreate = async () => {
    if (!validateForm()) return

    try {
      const response = await fetch('/api/teams', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description.trim() || undefined,
          team_leader_id: formData.team_leader_id || undefined,
          max_on_leave: formData.max_on_leave
        }),
      })

      if (response.ok) {
        setShowCreateDialog(false)
        resetForm()
        fetchTeams()
      } else {
        const result = await response.json()
        console.error('Failed to create team:', result.error)
        setFormErrors({ general: result.error })
      }
    } catch (error) {
      console.error('Error creating team:', error)
      setFormErrors({ general: 'Failed to create team' })
    }
  }

  const handleEdit = async () => {
    if (!validateForm() || !editingTeam) return

    try {
      const response = await fetch(`/api/teams/${editingTeam.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description.trim() || undefined,
          team_leader_id: formData.team_leader_id || undefined,
          max_on_leave: formData.max_on_leave
        }),
      })

      if (response.ok) {
        setShowEditDialog(false)
        setEditingTeam(null)
        resetForm()
        fetchTeams()
      } else {
        const result = await response.json()
        console.error('Failed to update team:', result.error)
        setFormErrors({ general: result.error })
      }
    } catch (error) {
      console.error('Error updating team:', error)
      setFormErrors({ general: 'Failed to update team' })
    }
  }

  const handleDelete = async (team: TeamWithMembers) => {
    if (!confirm(`Are you sure you want to delete team "${team.name}"? This action cannot be undone.`)) {
      return
    }

    try {
      const response = await fetch(`/api/teams/${team.id}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        fetchTeams()
      } else {
        const result = await response.json()
        alert(`Failed to delete team: ${result.error}`)
      }
    } catch (error) {
      console.error('Error deleting team:', error)
      alert('Failed to delete team')
    }
  }

  const openEditDialog = (team: TeamWithMembers) => {
    setEditingTeam(team)
    setFormData({
      name: team.name,
      description: team.description || '',
      team_leader_id: team.team_leader_id || '',
      max_on_leave: team.max_on_leave
    })
    setFormErrors({})
    setShowEditDialog(true)
  }

  const openCreateDialog = () => {
    resetForm()
    setShowCreateDialog(true)
  }

  const getFilteredTeams = () => {
    let filtered = teams

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(team =>
        team.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        team.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        team.team_leader?.full_name?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    // Apply leader filter
    if (filterBy === 'with_leader') {
      filtered = filtered.filter(team => team.team_leader_id)
    } else if (filterBy === 'without_leader') {
      filtered = filtered.filter(team => !team.team_leader_id)
    }

    return filtered
  }

  if (loading) {
    return (
      <DashboardLayout allowedRoles={['admin']}>
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading teams...</p>
          </div>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout allowedRoles={['admin']}>
      <div className="container mx-auto px-6 py-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Team Management</h1>
            <p className="text-gray-600 mt-2">Manage teams, leaders, and team members</p>
          </div>
          <div className="flex gap-3">
            <Link href="/admin/teams/hierarchy">
              <Button variant="outline">
                View Hierarchy
              </Button>
            </Link>
            <Button onClick={openCreateDialog}>
              Create Team
            </Button>
          </div>
        </div>

        {/* Search and Filter Controls */}
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="flex-1">
            <Input
              placeholder="Search teams by name, description, or team leader..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full"
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              value={filterBy}
              onChange={(e) => setFilterBy(e.target.value as 'all' | 'with_leader' | 'without_leader')}
            >
              <SelectItem value="all">All Teams</SelectItem>
              <SelectItem value="with_leader">With Team Leader</SelectItem>
              <SelectItem value="without_leader">Without Team Leader</SelectItem>
            </Select>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {getFilteredTeams().map((team) => (
            <Card key={team.id}>
              <CardHeader className="pb-4">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-lg">{team.name}</CardTitle>
                    {team.description && (
                      <p className="text-sm text-gray-600 mt-1">{team.description}</p>
                    )}
                  </div>
                  <Badge variant="secondary">
                    {(team as any).members?.length || 0} members
                  </Badge>
                </div>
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
                  {(team as any).stats && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Currently on Leave:</span>
                      <span className="font-medium">
                        {(team as any).stats.current_on_leave}/{team.max_on_leave}
                      </span>
                    </div>
                  )}
                </div>
                
                <div className="flex gap-2">
                  <Link href={`/admin/teams/${team.id}`} className="flex-1">
                    <Button variant="outline" size="sm" className="w-full">
                      View Details
                    </Button>
                  </Link>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => openEditDialog(team)}
                  >
                    Edit
                  </Button>
                  <Button 
                    variant="destructive" 
                    size="sm" 
                    onClick={() => handleDelete(team)}
                  >
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          
          {getFilteredTeams().length === 0 && teams.length > 0 && (
            <div className="col-span-full text-center py-12">
              <p className="text-gray-500 text-lg mb-4">No teams match your search criteria</p>
              <Button variant="outline" onClick={() => {
                setSearchTerm('')
                setFilterBy('all')
              }}>
                Clear Filters
              </Button>
            </div>
          )}
          
          {teams.length === 0 && (
            <div className="col-span-full text-center py-12">
              <p className="text-gray-500 text-lg mb-4">No teams found</p>
              <Button onClick={openCreateDialog}>Create Your First Team</Button>
            </div>
          )}
        </div>

        {/* Create Team Dialog */}
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Team</DialogTitle>
              <DialogDescription>
                Add a new team with a team leader and member limits.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {formErrors.general && (
                <div className="text-red-600 text-sm bg-red-50 p-3 rounded-md">
                  {formErrors.general}
                </div>
              )}

              <div>
                <Label htmlFor="name">Team Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter team name"
                />
                {formErrors.name && (
                  <p className="text-red-600 text-sm mt-1">{formErrors.name}</p>
                )}
              </div>

              <div>
                <Label htmlFor="description">Description</Label>
                <Input
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Enter team description (optional)"
                />
              </div>

              <div>
                <Label htmlFor="team_leader">Team Leader</Label>
                <Select
                  id="team_leader"
                  value={formData.team_leader_id}
                  onChange={(e) => setFormData({ ...formData, team_leader_id: e.target.value })}
                >
                  <SelectItem value="">No team leader</SelectItem>
                  {teamLeaders.map((leader) => (
                    <SelectItem key={leader.id} value={leader.id}>
                      {leader.full_name} ({leader.email})
                    </SelectItem>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="max_on_leave">Max Members on Leave</Label>
                <Input
                  id="max_on_leave"
                  type="number"
                  min="1"
                  max="50"
                  value={formData.max_on_leave}
                  onChange={(e) => setFormData({ ...formData, max_on_leave: parseInt(e.target.value) || 2 })}
                />
                {formErrors.max_on_leave && (
                  <p className="text-red-600 text-sm mt-1">{formErrors.max_on_leave}</p>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreate}>
                Create Team
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Team Dialog */}
        <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Team</DialogTitle>
              <DialogDescription>
                Update team details, leader, and member limits.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {formErrors.general && (
                <div className="text-red-600 text-sm bg-red-50 p-3 rounded-md">
                  {formErrors.general}
                </div>
              )}

              <div>
                <Label htmlFor="edit-name">Team Name *</Label>
                <Input
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter team name"
                />
                {formErrors.name && (
                  <p className="text-red-600 text-sm mt-1">{formErrors.name}</p>
                )}
              </div>

              <div>
                <Label htmlFor="edit-description">Description</Label>
                <Input
                  id="edit-description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Enter team description (optional)"
                />
              </div>

              <div>
                <Label htmlFor="edit-team_leader">Team Leader</Label>
                <Select
                  id="edit-team_leader"
                  value={formData.team_leader_id}
                  onChange={(e) => setFormData({ ...formData, team_leader_id: e.target.value })}
                >
                  <SelectItem value="">No team leader</SelectItem>
                  {teamLeaders.map((leader) => (
                    <SelectItem key={leader.id} value={leader.id}>
                      {leader.full_name} ({leader.email})
                    </SelectItem>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="edit-max_on_leave">Max Members on Leave</Label>
                <Input
                  id="edit-max_on_leave"
                  type="number"
                  min="1"
                  max="50"
                  value={formData.max_on_leave}
                  onChange={(e) => setFormData({ ...formData, max_on_leave: parseInt(e.target.value) || 2 })}
                />
                {formErrors.max_on_leave && (
                  <p className="text-red-600 text-sm mt-1">{formErrors.max_on_leave}</p>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowEditDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleEdit}>
                Update Team
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  )
}