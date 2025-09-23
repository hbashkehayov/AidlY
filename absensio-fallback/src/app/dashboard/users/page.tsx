'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Search, Edit, Trash2, Plus, Key, FileText, Users as UsersIcon, Eye } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { type User, type UserRole, type Team } from '@/lib/types'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getAvatarUrl } from '@/lib/utils'
import Link from 'next/link'

const roleVariants = {
  employee: 'secondary',
  team_lead: 'default',
  team_leader: 'default',
  accountant: 'outline',
  admin: 'outline',
} as const

interface UserWithTeam extends User {
  team?: { id: string; name: string; description?: string }
  avatar_url?: string
}

interface AuditLog {
  leaveRequests: any[]
  balanceHistory: any[]
  sickNotes: any[]
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserWithTeam[]>([])
  const [filteredUsers, setFilteredUsers] = useState<UserWithTeam[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('')
  const [isLoading, setIsLoading] = useState(true)
  const [currentUser, setCurrentUser] = useState<User | null>(null)

  // Dialog states
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [showCreateUserDialog, setShowCreateUserDialog] = useState(false)
  const [showCreateTeamDialog, setShowCreateTeamDialog] = useState(false)
  const [showPasswordResetDialog, setShowPasswordResetDialog] = useState(false)
  const [showAuditLogsDialog, setShowAuditLogsDialog] = useState(false)
  const [selectedUser, setSelectedUser] = useState<UserWithTeam | null>(null)
  const [auditLogs, setAuditLogs] = useState<AuditLog | null>(null)

  // Form states for editing
  const [editFullName, setEditFullName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editRole, setEditRole] = useState<UserRole>('employee')
  const [editTeamId, setEditTeamId] = useState<string>('')
  const [editAnnualLeaveDays, setEditAnnualLeaveDays] = useState<number>(0)

  // Form states for creating user
  const [createFullName, setCreateFullName] = useState('')
  const [createEmail, setCreateEmail] = useState('')
  const [createPassword, setCreatePassword] = useState('')
  const [createRole, setCreateRole] = useState<UserRole>('employee')
  const [createTeamId, setCreateTeamId] = useState<string>('')
  const [createAnnualLeaveDays, setCreateAnnualLeaveDays] = useState<number>(25)

  // Form states for creating team
  const [teamName, setTeamName] = useState('')
  const [teamDescription, setTeamDescription] = useState('')
  const [teamLeaderId, setTeamLeaderId] = useState<string>('')

  // Form states for password reset
  const [newPassword, setNewPassword] = useState('')

  // Loading states
  const [isUpdating, setIsUpdating] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isCreatingUser, setIsCreatingUser] = useState(false)
  const [isCreatingTeam, setIsCreatingTeam] = useState(false)
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [isLoadingAuditLogs, setIsLoadingAuditLogs] = useState(false)

  const supabase = createClient()

  useEffect(() => {
    checkAuthAndLoadData()
  }, [])

  useEffect(() => {
    let filtered = users

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(user =>
        user.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.team?.name?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    // Apply team filter
    if (selectedTeamFilter && selectedTeamFilter !== 'all-teams') {
      if (selectedTeamFilter === 'unassigned') {
        filtered = filtered.filter(user => !user.team_id)
      } else {
        filtered = filtered.filter(user => user.team_id === selectedTeamFilter)
      }
    }

    // Apply role filter
    if (selectedRoleFilter && selectedRoleFilter !== 'all-roles') {
      filtered = filtered.filter(user => user.role === selectedRoleFilter)
    }

    setFilteredUsers(filtered)
  }, [searchTerm, selectedTeamFilter, selectedRoleFilter, users])

  // Group users by team
  const groupedUsers = filteredUsers.reduce((acc, user) => {
    const teamName = user.team?.name || 'Unassigned'
    const teamId = user.team?.id || 'unassigned'

    if (!acc[teamId]) {
      acc[teamId] = {
        name: teamName,
        users: []
      }
    }
    acc[teamId].users.push(user)
    return acc
  }, {} as Record<string, { name: string; users: UserWithTeam[] }>)

  // Sort teams alphabetically, with "Unassigned" at the end
  const sortedTeams = Object.entries(groupedUsers).sort(([aId, a], [bId, b]) => {
    if (aId === 'unassigned') return 1
    if (bId === 'unassigned') return -1
    return a.name.localeCompare(b.name)
  })

  const checkAuthAndLoadData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (!profile || profile.role !== 'admin') {
        return
      }

      setCurrentUser(profile as User)
      await Promise.all([loadUsers(), loadTeams()])
    } catch (error) {
      toast.error('Failed to authenticate')
    }
  }

  const loadUsers = async () => {
    setIsLoading(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id,
          email,
          full_name,
          role,
          team_id,
          annual_leave_days,
          used_leave_days,
          avatar_url,
          created_at,
          updated_at,
          metadata,
          team:teams!profiles_team_id_fkey(id, name, description)
        `)
        .order('created_at', { ascending: false })

      if (error) {
        toast.error('Error fetching users')
        return
      }

      setUsers(data || [])
    } catch (error) {
      toast.error('Failed to load users')
    } finally {
      setIsLoading(false)
    }
  }

  const loadTeams = async () => {
    try {
      const { data, error } = await supabase
        .from('teams')
        .select(`
          id,
          name,
          description,
          team_leader_id,
          created_at,
          updated_at
        `)
        .order('name')

      if (error) {
        toast.error('Error fetching teams')
        return
      }

      setTeams(data || [])
    } catch (error) {
      toast.error('Failed to load teams')
    }
  }

  const handleEditUser = async () => {
    if (!selectedUser) return

    setIsUpdating(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: editFullName,
          email: editEmail,
          role: editRole,
          team_id: editTeamId || null,
          annual_leave_days: editAnnualLeaveDays
        })
        .eq('id', selectedUser.id)

      if (error) {
        toast.error('Failed to update user')
        return
      }

      toast.success('User updated successfully')
      await loadUsers()
      setShowEditDialog(false)
      resetEditForm()
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsUpdating(false)
    }
  }

  const handleDeleteUser = async () => {
    if (!selectedUser) return

    setIsDeleting(true)
    try {
      const response = await fetch(`/api/users/${selectedUser.id}`, {
        method: 'DELETE',
      })

      const data = await response.json()

      if (!response.ok) {
        toast.error(data.error || 'Failed to delete user')
        return
      }

      toast.success('User deleted successfully')
      await loadUsers()
      setShowDeleteDialog(false)
      setSelectedUser(null)
    } catch (error) {
      console.error('Error deleting user:', error)
      toast.error('An unexpected error occurred')
    } finally {
      setIsDeleting(false)
    }
  }

  const openEditDialog = (user: UserWithTeam) => {
    setSelectedUser(user)
    setEditFullName(user.full_name || '')
    setEditEmail(user.email || '')
    setEditRole(user.role)
    setEditTeamId(user.team_id || '')
    setEditAnnualLeaveDays(user.annual_leave_days || 0)
    setShowEditDialog(true)
  }

  const openDeleteDialog = (user: UserWithTeam) => {
    setSelectedUser(user)
    setShowDeleteDialog(true)
  }

  const resetEditForm = () => {
    setEditFullName('')
    setEditEmail('')
    setEditRole('employee')
    setEditTeamId('')
    setEditAnnualLeaveDays(0)
    setSelectedUser(null)
  }

  const resetCreateUserForm = () => {
    setCreateFullName('')
    setCreateEmail('')
    setCreatePassword('')
    setCreateRole('employee')
    setCreateTeamId('')
    setCreateAnnualLeaveDays(25)
  }

  const resetCreateTeamForm = () => {
    setTeamName('')
    setTeamDescription('')
    setTeamLeaderId('')
  }

  const resetPasswordForm = () => {
    setNewPassword('')
  }

  const handleCreateUser = async () => {
    if (!createFullName || !createEmail || !createPassword) {
      toast.error('Please fill in all required fields')
      return
    }

    setIsCreatingUser(true)
    try {
      const requestBody = {
        full_name: createFullName,
        email: createEmail,
        password: createPassword,
        role: createRole,
        team_id: createTeamId || null,
        annual_leave_days: createAnnualLeaveDays,
      }

      console.log('Frontend sending data:', requestBody)

      const response = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      })

      const data = await response.json()

      if (!response.ok) {
        toast.error(data.error || 'Failed to create user')
        return
      }

      toast.success('User created successfully')
      await loadUsers()
      setShowCreateUserDialog(false)
      resetCreateUserForm()
    } catch (error) {
      console.error('Error creating user:', error)
      toast.error('An unexpected error occurred')
    } finally {
      setIsCreatingUser(false)
    }
  }

  const handleCreateTeam = async () => {
    if (!teamName) {
      toast.error('Team name is required')
      return
    }

    setIsCreatingTeam(true)
    try {
      const { error } = await supabase
        .from('teams')
        .insert({
          name: teamName,
          description: teamDescription,
          team_leader_id: teamLeaderId || null
        })

      if (error) {
        toast.error('Failed to create team')
        return
      }

      toast.success('Team created successfully')
      await loadTeams()
      setShowCreateTeamDialog(false)
      resetCreateTeamForm()
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsCreatingTeam(false)
    }
  }

  const handlePasswordReset = async () => {
    if (!selectedUser || !newPassword) {
      toast.error('Password is required')
      return
    }

    setIsResettingPassword(true)
    try {
      const { error } = await supabase.auth.admin.updateUserById(selectedUser.id, {
        password: newPassword
      })

      if (error) {
        toast.error('Failed to reset password')
        return
      }

      toast.success('Password reset successfully')
      setShowPasswordResetDialog(false)
      resetPasswordForm()
      setSelectedUser(null)
    } catch (error) {
      toast.error('An unexpected error occurred')
    } finally {
      setIsResettingPassword(false)
    }
  }

  const loadAuditLogs = async (userId: string) => {
    setIsLoadingAuditLogs(true)
    try {
      // Load leave requests
      const { data: leaveRequests, error: leaveError } = await supabase
        .from('leave_requests')
        .select(`
          id,
          type,
          start_date,
          end_date,
          working_days,
          status,
          created_at,
          approved_at,
          rejection_reason,
          note,
          approver:profiles!leave_requests_approver_id_fkey(full_name, email)
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      // Load balance history
      const { data: balanceHistory, error: balanceError } = await supabase
        .from('leave_balance_audit')
        .select(`
          id,
          old_value,
          new_value,
          change_reason,
          created_at,
          changed_by:profiles!leave_balance_audit_changed_by_fkey(full_name, email)
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      // Load sick notes (only file_url and basic info based on actual schema)
      const { data: sickNotes, error: sickError } = await supabase
        .from('sick_notes')
        .select(`
          id,
          file_url,
          start_date,
          end_date,
          created_at,
          updated_at
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      if (leaveError) {
        console.error('Leave requests error:', leaveError)
        toast.error('Failed to load leave requests')
      }

      if (balanceError) {
        console.error('Balance history error:', balanceError)
        toast.error('Failed to load balance history')
      }

      if (sickError) {
        console.error('Sick notes error:', sickError)
        toast.error('Failed to load sick notes')
      }

      setAuditLogs({
        leaveRequests: leaveRequests || [],
        balanceHistory: balanceHistory || [],
        sickNotes: sickNotes || []
      })
    } catch (error) {
      console.error('Audit logs error:', error)
      toast.error('Failed to load audit logs')
    } finally {
      setIsLoadingAuditLogs(false)
    }
  }

  const openAuditLogsDialog = async (user: UserWithTeam) => {
    setSelectedUser(user)
    setShowAuditLogsDialog(true)
    await loadAuditLogs(user.id)
  }

  const openPasswordResetDialog = (user: UserWithTeam) => {
    setSelectedUser(user)
    setShowPasswordResetDialog(true)
  }

  const getTeamLeaderCandidates = () => {
    return users.filter(user =>
      ['team_lead', 'team_leader', 'admin'].includes(user.role)
    )
  }

  if (!currentUser) {
    return <div>Access denied</div>
  }

  if (isLoading) {
    return <div className="p-6">Loading...</div>
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">User Management</h1>
          <p className="text-muted-foreground">
            Manage user accounts, roles, and permissions
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setShowCreateTeamDialog(true)} variant="outline">
            <UsersIcon className="h-4 w-4 mr-2" />
            New Team
          </Button>
          <Button onClick={() => setShowCreateUserDialog(true)} className="bg-black text-white hover:bg-gray-800">
            <Plus className="h-4 w-4 mr-2" />
            New User
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Users</CardTitle>
          <CardDescription>
            Manage your organization&apos;s user accounts and roles
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4 mb-6 flex-wrap">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search users..."
                className="pl-10"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="team-filter" className="text-sm font-medium whitespace-nowrap">
                Filter by Team:
              </Label>
              <Select value={selectedTeamFilter} onValueChange={setSelectedTeamFilter}>
                <SelectTrigger className="w-[180px]" id="team-filter">
                  <SelectValue placeholder="All Teams" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all-teams">All Teams</SelectItem>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {teams.map(team => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="role-filter" className="text-sm font-medium whitespace-nowrap">
                Filter by Role:
              </Label>
              <Select value={selectedRoleFilter} onValueChange={setSelectedRoleFilter}>
                <SelectTrigger className="w-[140px]" id="role-filter">
                  <SelectValue placeholder="All Roles" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all-roles">All Roles</SelectItem>
                  <SelectItem value="employee">Employee</SelectItem>
                  <SelectItem value="team_leader">Team Leader</SelectItem>
                  <SelectItem value="accountant">Accountant</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(selectedTeamFilter && selectedTeamFilter !== 'all-teams') ||
             (selectedRoleFilter && selectedRoleFilter !== 'all-roles') ||
             searchTerm ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchTerm('')
                  setSelectedTeamFilter('')
                  setSelectedRoleFilter('')
                }}
                className="text-muted-foreground hover:text-foreground"
              >
                Clear Filters
              </Button>
            ) : null}
          </div>

          <div className="space-y-6">
            {sortedTeams.length > 0 ? (
              sortedTeams.map(([teamId, teamData]) => (
                <div key={teamId} className="space-y-3">
                  {/* Team Header */}
                  <div className="flex items-center gap-3 py-3 px-4 bg-black text-white rounded-lg border">
                    <UsersIcon className="h-5 w-5 text-white" />
                    <h3 className="font-semibold text-lg text-white">{teamData.name}</h3>
                    <Badge variant="outline" className="ml-auto bg-white text-black border-white">
                      {teamData.users.length} member{teamData.users.length !== 1 ? 's' : ''}
                    </Badge>
                  </div>

                  {/* Team Members Table */}
                  <div className="border rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/30">
                          <TableHead>User</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Leave Balance</TableHead>
                          <TableHead>Join Date</TableHead>
                          <TableHead className="w-[140px]">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {teamData.users.map((userData) => (
                          <TableRow key={userData.id}>
                            <TableCell className="font-medium">
                              <Link href={`/dashboard/profile/${userData.id}`} className="flex items-center gap-3 hover:text-primary transition-colors">
                                <Avatar className="h-8 w-8">
                                  <AvatarImage
                                    src={getAvatarUrl(userData.avatar_url, userData.email)}
                                    alt={userData.full_name}
                                  />
                                  <AvatarFallback className="text-xs bg-gradient-to-br from-blue-400 to-purple-600 text-white">
                                    {userData.full_name?.charAt(0).toUpperCase() || 'U'}
                                  </AvatarFallback>
                                </Avatar>
                                <span>{userData.full_name || 'N/A'}</span>
                              </Link>
                            </TableCell>
                            <TableCell>{userData.email}</TableCell>
                            <TableCell>
                              <Badge
                                variant={roleVariants[userData.role as keyof typeof roleVariants]}
                                className={userData.role === 'admin' ? 'border-2 border-red-500' : ''}
                              >
                                {userData.role.replace('_', ' ').charAt(0).toUpperCase() +
                                 userData.role.replace('_', ' ').slice(1)}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="text-sm">
                                <div>Annual: {userData.annual_leave_days} days</div>
                                <div className="text-muted-foreground">
                                  Used: {userData.used_leave_days} days
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              {userData.created_at
                                ? format(new Date(userData.created_at), 'MMM d, yyyy')
                                : 'N/A'
                              }
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openEditDialog(userData)}
                                  title="Edit user"
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openPasswordResetDialog(userData)}
                                  title="Reset password"
                                >
                                  <Key className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openAuditLogsDialog(userData)}
                                  title="View audit logs"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openDeleteDialog(userData)}
                                  title="Delete user"
                                  className="text-red-600 hover:text-red-800"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                {searchTerm ? 'No users found matching your search' : 'No users found'}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Edit User Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
            <DialogDescription>
              Update user information and paid leave balance
            </DialogDescription>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="edit-name">Full Name</Label>
                <Input
                  id="edit-name"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  disabled={isUpdating}
                />
              </div>
              <div>
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  disabled={isUpdating}
                />
              </div>
              <div>
                <Label htmlFor="edit-role">Role</Label>
                <Select value={editRole} onValueChange={(value: UserRole) => setEditRole(value)} disabled={isUpdating}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="employee">Employee</SelectItem>
                    <SelectItem value="team_leader">Team Leader</SelectItem>
                    <SelectItem value="accountant">Accountant</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="edit-team">Team</Label>
                <Select value={editTeamId || "no-team"} onValueChange={(value) => setEditTeamId(value === "no-team" ? "" : value)} disabled={isUpdating}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select team (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no-team">No Team</SelectItem>
                    {teams.map(team => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="edit-annual-days">Annual Leave Days</Label>
                <Input
                  id="edit-annual-days"
                  type="number"
                  min="0"
                  value={editAnnualLeaveDays}
                  onChange={(e) => setEditAnnualLeaveDays(parseInt(e.target.value) || 0)}
                  disabled={isUpdating}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Default paid leave balance for this user
                </p>
              </div>
              <div className="flex gap-2 pt-4">
                <Button onClick={handleEditUser} disabled={isUpdating} className="flex-1">
                  {isUpdating ? 'Updating...' : 'Update User'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowEditDialog(false)
                    resetEditForm()
                  }}
                  disabled={isUpdating}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete User Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="text-red-600">Delete User</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this user? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-4">
              <div className="p-4 bg-red-50 dark:bg-red-950/20 rounded-lg">
                <h4 className="font-medium text-red-900 dark:text-red-100">
                  {selectedUser.full_name}
                </h4>
                <p className="text-sm text-red-700 dark:text-red-300 mt-1">
                  {selectedUser.email} • {selectedUser.role}
                </p>
              </div>
              <div className="flex gap-2 pt-4">
                <Button
                  variant="destructive"
                  onClick={handleDeleteUser}
                  disabled={isDeleting}
                  className="flex-1"
                >
                  {isDeleting ? 'Deleting...' : 'Delete User'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowDeleteDialog(false)
                    setSelectedUser(null)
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

      {/* Create User Dialog */}
      <Dialog open={showCreateUserDialog} onOpenChange={setShowCreateUserDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Create New User</DialogTitle>
            <DialogDescription>
              Create a new user account with role and team assignment
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="create-name">Full Name *</Label>
              <Input
                id="create-name"
                value={createFullName}
                onChange={(e) => setCreateFullName(e.target.value)}
                disabled={isCreatingUser}
                placeholder="Enter full name"
              />
            </div>
            <div>
              <Label htmlFor="create-email">Email *</Label>
              <Input
                id="create-email"
                type="email"
                value={createEmail}
                onChange={(e) => setCreateEmail(e.target.value)}
                disabled={isCreatingUser}
                placeholder="Enter email address"
              />
            </div>
            <div>
              <Label htmlFor="create-password">Password *</Label>
              <Input
                id="create-password"
                type="password"
                value={createPassword}
                onChange={(e) => setCreatePassword(e.target.value)}
                disabled={isCreatingUser}
                placeholder="Enter password"
              />
            </div>
            <div>
              <Label htmlFor="create-role">Role</Label>
              <Select value={createRole} onValueChange={(value: UserRole) => setCreateRole(value)} disabled={isCreatingUser}>
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employee">Employee</SelectItem>
                  <SelectItem value="team_leader">Team Leader</SelectItem>
                  <SelectItem value="accountant">Accountant</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="create-team">Team</Label>
              <Select value={createTeamId || "no-team"} onValueChange={(value) => setCreateTeamId(value === "no-team" ? "" : value)} disabled={isCreatingUser}>
                <SelectTrigger>
                  <SelectValue placeholder="Select team (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="no-team">No Team</SelectItem>
                  {teams.map(team => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="create-annual-days">Annual Leave Days</Label>
              <Input
                id="create-annual-days"
                type="number"
                min="0"
                value={createAnnualLeaveDays}
                onChange={(e) => setCreateAnnualLeaveDays(parseInt(e.target.value) || 25)}
                disabled={isCreatingUser}
              />
            </div>
            <div className="flex gap-2 pt-4">
              <Button onClick={handleCreateUser} disabled={isCreatingUser} className="flex-1 bg-black text-white hover:bg-gray-800">
                {isCreatingUser ? 'Creating...' : 'Create User'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setShowCreateUserDialog(false)
                  resetCreateUserForm()
                }}
                disabled={isCreatingUser}
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Team Dialog */}
      <Dialog open={showCreateTeamDialog} onOpenChange={setShowCreateTeamDialog}>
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
                disabled={isCreatingTeam}
                placeholder="Enter team name"
              />
            </div>
            <div>
              <Label htmlFor="team-description">Description</Label>
              <Textarea
                id="team-description"
                value={teamDescription}
                onChange={(e) => setTeamDescription(e.target.value)}
                disabled={isCreatingTeam}
                placeholder="Enter team description (optional)"
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="team-leader">Team Leader</Label>
              <Select value={teamLeaderId || "no-leader"} onValueChange={(value) => setTeamLeaderId(value === "no-leader" ? "" : value)} disabled={isCreatingTeam}>
                <SelectTrigger>
                  <SelectValue placeholder="Select team leader (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="no-leader">No Leader</SelectItem>
                  {getTeamLeaderCandidates().map(user => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.full_name} ({user.role.replace('_', ' ')})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 pt-4">
              <Button onClick={handleCreateTeam} disabled={isCreatingTeam} className="flex-1">
                {isCreatingTeam ? 'Creating...' : 'Create Team'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setShowCreateTeamDialog(false)
                  resetCreateTeamForm()
                }}
                disabled={isCreatingTeam}
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Password Reset Dialog */}
      <Dialog open={showPasswordResetDialog} onOpenChange={setShowPasswordResetDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Reset the password for {selectedUser?.full_name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="new-password">New Password</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={isResettingPassword}
                placeholder="Enter new password"
              />
            </div>
            <div className="flex gap-2 pt-4">
              <Button onClick={handlePasswordReset} disabled={isResettingPassword} className="flex-1">
                {isResettingPassword ? 'Resetting...' : 'Reset Password'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setShowPasswordResetDialog(false)
                  resetPasswordForm()
                  setSelectedUser(null)
                }}
                disabled={isResettingPassword}
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Audit Logs Dialog */}
      <Dialog open={showAuditLogsDialog} onOpenChange={setShowAuditLogsDialog}>
        <DialogContent className="sm:max-w-[800px] max-h-[600px]">
          <DialogHeader>
            <DialogTitle>Audit Logs - {selectedUser?.full_name}</DialogTitle>
            <DialogDescription>
              Complete leave history and activity for this user
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto">
            {isLoadingAuditLogs ? (
              <div className="text-center py-8">Loading audit logs...</div>
            ) : auditLogs ? (
              <Tabs defaultValue="leave-requests" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="leave-requests">Leave Requests</TabsTrigger>
                  <TabsTrigger value="balance-history">Balance History</TabsTrigger>
                  <TabsTrigger value="sick-notes">Sick Notes</TabsTrigger>
                </TabsList>

                <TabsContent value="leave-requests" className="space-y-4">
                  <h4 className="font-medium">Leave Requests ({auditLogs.leaveRequests.length})</h4>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {auditLogs.leaveRequests.length > 0 ? (
                      auditLogs.leaveRequests.map((request: any) => (
                        <div key={request.id} className="p-3 border rounded-lg">
                          <div className="flex justify-between items-start">
                            <div>
                              <div className="font-medium">{request.type} Leave</div>
                              <div className="text-sm text-muted-foreground">
                                {format(new Date(request.start_date), 'MMM d, yyyy')} - {format(new Date(request.end_date), 'MMM d, yyyy')}
                              </div>
                              <div className="text-sm">{request.working_days} working days</div>
                              {request.note && (
                                <div className="text-sm text-muted-foreground mt-1">Note: {request.note}</div>
                              )}
                            </div>
                            <Badge variant={request.status === 'approved' ? 'default' : request.status === 'rejected' ? 'destructive' : 'secondary'}>
                              {request.status}
                            </Badge>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-4 text-muted-foreground">No leave requests found</div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="balance-history" className="space-y-4">
                  <h4 className="font-medium">Balance Changes ({auditLogs.balanceHistory.length})</h4>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {auditLogs.balanceHistory.length > 0 ? (
                      auditLogs.balanceHistory.map((change: any) => {
                        const oldValue = parseFloat(change.old_value) || 0
                        const newValue = parseFloat(change.new_value) || 0
                        const difference = newValue - oldValue
                        const isIncrease = difference > 0
                        const isDecrease = difference < 0

                        return (
                          <div key={change.id} className="p-3 border rounded-lg">
                            <div className="flex justify-between items-start">
                              <div className="flex-1">
                                <div className="font-medium">
                                  {change.change_reason || 'Balance Change'}
                                </div>
                                <div className="text-sm mt-1">
                                  <span className="text-muted-foreground">From </span>
                                  <span className="font-medium">{oldValue} days</span>
                                  <span className="text-muted-foreground"> to </span>
                                  <span className="font-medium">{newValue} days</span>
                                </div>
                                <div className="text-sm mt-1">
                                  {difference !== 0 && (
                                    <span className={`font-medium ${isIncrease ? 'text-green-600' : isDecrease ? 'text-red-600' : 'text-gray-600'}`}>
                                      {isIncrease ? '+' : ''}{difference.toFixed(1)} days
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-muted-foreground mt-2">
                                  {format(new Date(change.created_at), 'MMM d, yyyy HH:mm')}
                                  {change.changed_by?.full_name && (
                                    <span> • by {change.changed_by.full_name}</span>
                                  )}
                                </div>
                              </div>
                              <div className="ml-4">
                                {isIncrease && (
                                  <Badge variant="default" className="bg-green-100 text-green-800 border-green-200">
                                    +{difference.toFixed(1)}
                                  </Badge>
                                )}
                                {isDecrease && (
                                  <Badge variant="destructive" className="bg-red-100 text-red-800 border-red-200">
                                    {difference.toFixed(1)}
                                  </Badge>
                                )}
                                {difference === 0 && (
                                  <Badge variant="outline">No Change</Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })
                    ) : (
                      <div className="text-center py-4 text-muted-foreground">No balance changes found</div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="sick-notes" className="space-y-4">
                  <h4 className="font-medium">Sick Notes ({auditLogs.sickNotes.length})</h4>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {auditLogs.sickNotes.length > 0 ? (
                      auditLogs.sickNotes.map((note: any) => (
                        <div key={note.id} className="p-3 border rounded-lg">
                          <div className="flex justify-between items-start">
                            <div>
                              <div className="font-medium">Sick Note Document</div>
                              <div className="text-sm text-muted-foreground">
                                {note.start_date && note.end_date ?
                                  `${format(new Date(note.start_date), 'MMM d, yyyy')} - ${format(new Date(note.end_date), 'MMM d, yyyy')}` :
                                  `Uploaded: ${format(new Date(note.created_at), 'MMM d, yyyy')}`
                                }
                              </div>
                              <div className="text-xs text-muted-foreground mt-1">
                                ID: {note.id.slice(0, 8)}...
                              </div>
                            </div>
                            <Button variant="outline" size="sm" asChild>
                              <a href={note.file_url} target="_blank" rel="noopener noreferrer">
                                <FileText className="h-4 w-4 mr-1" />
                                View
                              </a>
                            </Button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-4 text-muted-foreground">No sick notes found</div>
                    )}
                  </div>
                </TabsContent>
              </Tabs>
            ) : (
              <div className="text-center py-8 text-muted-foreground">Failed to load audit logs</div>
            )}
          </div>
          <div className="flex justify-end pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setShowAuditLogsDialog(false)
                setSelectedUser(null)
                setAuditLogs(null)
              }}
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}