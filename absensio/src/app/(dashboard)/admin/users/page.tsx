'use client'

import { useEffect, useState } from 'react'
import { DashboardLayout } from '@/components/layout/dashboard-layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectItem } from '@/components/ui/select'
import { 
  Users, 
  Edit, 
  Trash2, 
  Search,
  Mail,
  Calendar,
  Building
} from 'lucide-react'

interface User {
  id: string
  full_name: string
  email: string
  role: 'admin' | 'employee' | 'team_leader' | 'accountant'
  team_id: string | null
  annual_leave_days: number
  used_leave_days: number
  created_at: string
  updated_at: string
  team?: {
    id: string
    name: string
    team_leader?: {
      full_name: string
    }
  }
  stats?: {
    available_leave_days: number
    leave_balance_percentage: number
    total_requests: number
    pending_requests: number
    approved_requests: number
  }
}

interface Team {
  id: string
  name: string
  description?: string
  team_leader_id?: string
}

interface UserFormData {
  full_name: string
  email: string
  role: 'admin' | 'employee' | 'team_leader' | 'accountant'
  team_id: string | null
  annual_leave_days: number
  used_leave_days: number
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [formData, setFormData] = useState<UserFormData>({
    full_name: '',
    email: '',
    role: 'employee',
    team_id: null,
    annual_leave_days: 20,
    used_leave_days: 0
  })
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'employee' | 'team_leader' | 'accountant'>('all')
  const [teamFilter, setTeamFilter] = useState<'all' | 'with_team' | 'without_team'>('all')

  useEffect(() => {
    fetchUsers()
    fetchTeams()
  }, [])

  const fetchUsers = async () => {
    try {
      const response = await fetch('/api/users?include_team=true&include_stats=true', {
        headers: {
          'Cache-Control': 'no-cache'
        }
      })
      const result = await response.json()
      
      if (response.ok) {
        setUsers(result.data || [])
      } else {
        console.error('Failed to fetch users:', result.error)
      }
    } catch (error) {
      console.error('Error fetching users:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchTeams = async () => {
    try {
      const response = await fetch('/api/teams')
      const result = await response.json()
      
      if (response.ok) {
        setTeams(result.data || [])
      } else {
        console.error('Failed to fetch teams:', result.error)
      }
    } catch (error) {
      console.error('Error fetching teams:', error)
    }
  }

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {}
    
    if (!formData.full_name.trim()) {
      errors.full_name = 'Full name is required'
    }
    
    if (!formData.email.trim()) {
      errors.email = 'Email is required'
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(formData.email)) {
        errors.email = 'Invalid email format'
      }
    }

    if (formData.annual_leave_days < 0 || formData.annual_leave_days > 365) {
      errors.annual_leave_days = 'Annual leave days must be between 0 and 365'
    }

    if (formData.used_leave_days < 0 || formData.used_leave_days > formData.annual_leave_days) {
      errors.used_leave_days = 'Used leave days must be between 0 and annual leave days'
    }

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const resetForm = () => {
    setFormData({
      full_name: '',
      email: '',
      role: 'employee',
      team_id: null,
      annual_leave_days: 20,
      used_leave_days: 0
    })
    setFormErrors({})
  }

  const handleEdit = async () => {
    if (!validateForm() || !editingUser) return

    try {
      const updateData: Partial<UserFormData> = {
        full_name: formData.full_name.trim(),
        role: formData.role,
        team_id: formData.team_id,
        annual_leave_days: formData.annual_leave_days,
        used_leave_days: formData.used_leave_days
      }

      const response = await fetch(`/api/users/${editingUser.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateData),
      })

      if (response.ok) {
        const result = await response.json()
        const updatedUser = result.data
        
        // Update the user in local state, preserving existing stats
        setUsers(prevUsers => 
          prevUsers.map(user => {
            if (user.id === updatedUser.id) {
              // Preserve existing stats and recalculate if needed
              const preservedStats = user.stats ? {
                ...user.stats,
                available_leave_days: updatedUser.annual_leave_days - updatedUser.used_leave_days,
                leave_balance_percentage: Math.round(((updatedUser.annual_leave_days - updatedUser.used_leave_days) / updatedUser.annual_leave_days) * 100)
              } : undefined
              
              return {
                ...updatedUser,
                stats: preservedStats
              }
            }
            return user
          })
        )
        
        setShowEditDialog(false)
        setEditingUser(null)
        resetForm()
      } else {
        const result = await response.json()
        console.error('Failed to update user:', result.error)
        setFormErrors({ general: result.error })
      }
    } catch (error) {
      console.error('Error updating user:', error)
      setFormErrors({ general: 'Failed to update user' })
    }
  }

  const handleDelete = async (user: User) => {
    if (!confirm(`Are you sure you want to delete user "${user.full_name}"? This action cannot be undone.`)) {
      return
    }

    try {
      const response = await fetch(`/api/users/${user.id}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        fetchUsers()
      } else {
        const result = await response.json()
        alert(`Failed to delete user: ${result.error}`)
      }
    } catch (error) {
      console.error('Error deleting user:', error)
      alert('Failed to delete user')
    }
  }

  const openEditDialog = (user: User) => {
    setEditingUser(user)
    setFormData({
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      team_id: user.team_id,
      annual_leave_days: user.annual_leave_days,
      used_leave_days: user.used_leave_days
    })
    setFormErrors({})
    setShowEditDialog(true)
  }

  const getFilteredUsers = () => {
    let filtered = users

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(user =>
        user.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.team?.name?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    // Apply role filter
    if (roleFilter !== 'all') {
      filtered = filtered.filter(user => user.role === roleFilter)
    }

    // Apply team filter
    if (teamFilter === 'with_team') {
      filtered = filtered.filter(user => user.team_id)
    } else if (teamFilter === 'without_team') {
      filtered = filtered.filter(user => !user.team_id)
    }

    return filtered
  }

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-800 border-red-200'
      case 'team_leader': return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'accountant': return 'bg-green-100 text-green-800 border-green-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getLeaveBalanceColor = (percentage: number) => {
    if (percentage >= 80) return 'text-green-600'
    if (percentage >= 50) return 'text-yellow-600'
    return 'text-red-600'
  }

  if (loading) {
    return (
      <DashboardLayout allowedRoles={['admin']}>
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading users...</p>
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
            <h1 className="text-3xl font-bold text-gray-900">User Management</h1>
            <p className="text-gray-600 mt-2">Manage users, roles, and team assignments</p>
          </div>
          <div className="flex gap-3">
            <div className="text-sm text-gray-600">
              Total Users: {users.length}
            </div>
          </div>
        </div>

        {/* Search and Filter Controls */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="md:col-span-2">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search users by name, email, or team..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          <div>
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
            >
              <SelectItem value="all">All Roles</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="team_leader">Team Leader</SelectItem>
              <SelectItem value="accountant">Accountant</SelectItem>
              <SelectItem value="employee">Employee</SelectItem>
            </Select>
          </div>
          <div>
            <Select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value as typeof teamFilter)}
            >
              <SelectItem value="all">All Teams</SelectItem>
              <SelectItem value="with_team">With Team</SelectItem>
              <SelectItem value="without_team">Without Team</SelectItem>
            </Select>
          </div>
        </div>

        {/* Users Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {getFilteredUsers().map((user) => (
            <Card key={user.id} className="hover:shadow-lg transition-shadow">
              <CardHeader className="pb-4">
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                      <span className="text-blue-600 font-semibold text-sm">
                        {user.full_name.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <CardTitle className="text-lg">{user.full_name}</CardTitle>
                      <div className="flex items-center gap-1 text-sm text-gray-600">
                        <Mail className="w-3 h-3" />
                        {user.email}
                      </div>
                    </div>
                  </div>
                  <Badge className={getRoleBadgeColor(user.role)}>
                    {user.role.replace('_', ' ')}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Building className="w-4 h-4 text-gray-400" />
                      <span className="text-gray-600">Team:</span>
                    </div>
                    <span className="font-medium">
                      {user.team?.name || 'No team assigned'}
                    </span>
                  </div>
                  
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span className="text-gray-600">Leave Balance:</span>
                    </div>
                    <div className="text-right">
                      <span className="font-medium">
                        {user.stats?.available_leave_days || (user.annual_leave_days - user.used_leave_days)}
                      </span>
                      <span className="text-gray-500">/{user.annual_leave_days}</span>
                    </div>
                  </div>
                  
                  {user.stats && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Usage:</span>
                      <span className={`font-medium ${getLeaveBalanceColor(user.stats.leave_balance_percentage)}`}>
                        {user.stats.leave_balance_percentage}% remaining
                      </span>
                    </div>
                  )}

                  {user.stats && user.stats.pending_requests > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Pending Requests:</span>
                      <Badge variant="secondary">
                        {user.stats.pending_requests}
                      </Badge>
                    </div>
                  )}
                </div>
                
                <div className="flex gap-2 pt-2 border-t">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => openEditDialog(user)}
                    className="flex-1"
                  >
                    <Edit className="w-4 h-4 mr-1" />
                    Edit
                  </Button>
                  <Button 
                    variant="destructive" 
                    size="sm" 
                    onClick={() => handleDelete(user)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          
          {getFilteredUsers().length === 0 && users.length > 0 && (
            <div className="col-span-full text-center py-12">
              <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 text-lg mb-4">No users match your search criteria</p>
              <Button variant="outline" onClick={() => {
                setSearchTerm('')
                setRoleFilter('all')
                setTeamFilter('all')
              }}>
                Clear Filters
              </Button>
            </div>
          )}
          
          {users.length === 0 && (
            <div className="col-span-full text-center py-12">
              <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 text-lg mb-4">No users found</p>
              <p className="text-gray-400 text-sm">Users will appear here once they register</p>
            </div>
          )}
        </div>

        {/* Edit User Dialog */}
        <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Edit User</DialogTitle>
              <DialogDescription>
                Update user details, role, and team assignment.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {formErrors.general && (
                <div className="text-red-600 text-sm bg-red-50 p-3 rounded-md">
                  {formErrors.general}
                </div>
              )}

              <div>
                <Label htmlFor="edit-full_name">Full Name *</Label>
                <Input
                  id="edit-full_name"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  placeholder="Enter full name"
                />
                {formErrors.full_name && (
                  <p className="text-red-600 text-sm mt-1">{formErrors.full_name}</p>
                )}
              </div>

              <div>
                <Label htmlFor="edit-email">Email *</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="Enter email address"
                  disabled
                  className="bg-gray-50"
                />
                <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
              </div>

              <div>
                <Label htmlFor="edit-role">Role *</Label>
                <Select
                  id="edit-role"
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value as UserFormData['role'] })}
                >
                  <SelectItem value="employee">Employee</SelectItem>
                  <SelectItem value="team_leader">Team Leader</SelectItem>
                  <SelectItem value="accountant">Accountant</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </Select>
              </div>

              <div>
                <Label htmlFor="edit-team">Team Assignment</Label>
                <Select
                  id="edit-team"
                  value={formData.team_id || ''}
                  onChange={(e) => setFormData({ ...formData, team_id: e.target.value || null })}
                >
                  <SelectItem value="">No team assigned</SelectItem>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="edit-annual_leave_days">Annual Leave Days</Label>
                  <Input
                    id="edit-annual_leave_days"
                    type="number"
                    min="0"
                    max="365"
                    value={formData.annual_leave_days}
                    onChange={(e) => setFormData({ ...formData, annual_leave_days: parseInt(e.target.value) || 0 })}
                  />
                  {formErrors.annual_leave_days && (
                    <p className="text-red-600 text-sm mt-1">{formErrors.annual_leave_days}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="edit-used_leave_days">Used Leave Days</Label>
                  <Input
                    id="edit-used_leave_days"
                    type="number"
                    min="0"
                    max={formData.annual_leave_days}
                    value={formData.used_leave_days}
                    onChange={(e) => setFormData({ ...formData, used_leave_days: parseInt(e.target.value) || 0 })}
                  />
                  {formErrors.used_leave_days && (
                    <p className="text-red-600 text-sm mt-1">{formErrors.used_leave_days}</p>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowEditDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleEdit}>
                Update User
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  )
}