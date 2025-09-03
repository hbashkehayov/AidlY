import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export type UserRole = 'admin' | 'employee' | 'team_leader' | 'accountant'

export interface UserWithRole {
  id: string
  email: string
  role: UserRole
  teamId?: string | null
  annualLeaveDays: number
  usedLeaveDays: number
  metadata?: Record<string, any>
}

export async function getUser(): Promise<UserWithRole | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) return null

  // Fetch user role and team from profiles table
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, team_id, annual_leave_days, used_leave_days, metadata')
    .eq('id', user.id)
    .single()

  return {
    id: user.id,
    email: user.email!,
    role: profile?.role || 'employee',
    teamId: profile?.team_id || null,
    annualLeaveDays: profile?.annual_leave_days || 20,
    usedLeaveDays: profile?.used_leave_days || 0,
    metadata: profile?.metadata || {}
  }
}

export async function requireAuth(allowedRoles?: UserRole[]) {
  const user = await getUser()
  
  if (!user) {
    redirect('/login')
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect('/unauthorized')
  }

  return user
}

export async function requireRole(role: UserRole | UserRole[]) {
  const roles = Array.isArray(role) ? role : [role]
  return requireAuth(roles)
}

export const permissions = {
  admin: ['all'],
  team_leader: [
    'view_team_attendance',
    'approve_team_leave',
    'reject_team_leave',
    'view_team_reports',
    'manage_team_schedules',
    'view_team_sick_notes'
  ],
  accountant: [
    'view_all_leave',
    'view_all_sick_notes',
    'download_pdf_reports',
    'view_financial_reports',
    'export_data'
  ],
  employee: [
    'view_own_attendance',
    'submit_leave_request',
    'upload_sick_note',
    'view_own_reports',
    'view_own_leave_balance'
  ]
}

export function hasPermission(userRole: UserRole, permission: string): boolean {
  if (userRole === 'admin') return true
  return permissions[userRole]?.includes(permission) || false
}

export async function isTeamLeaderOf(userId: string, targetUserId: string): Promise<boolean> {
  const supabase = await createClient()
  
  // Check if the user is a team leader
  const { data: leader } = await supabase
    .from('profiles')
    .select('role, team_id')
    .eq('id', userId)
    .single()
  
  if (leader?.role !== 'team_leader') return false
  
  // Check if the target user is in the same team
  const { data: targetUser } = await supabase
    .from('profiles')
    .select('team_id')
    .eq('id', targetUserId)
    .single()
  
  return leader.team_id === targetUser?.team_id
}

export async function getTeamMembers(userId: string): Promise<string[]> {
  const supabase = await createClient()
  
  // Get the user's team
  const { data: user } = await supabase
    .from('profiles')
    .select('team_id')
    .eq('id', userId)
    .single()
  
  if (!user?.team_id) return []
  
  // Get all team members
  const { data: members } = await supabase
    .from('profiles')
    .select('id')
    .eq('team_id', user.team_id)
  
  return members?.map(m => m.id) || []
}