export type UserRole = 'employee' | 'team_lead' | 'team_leader' | 'accountant' | 'admin'

export interface User {
  id: string
  email: string
  full_name: string
  role: UserRole
  team_id?: string
  annual_leave_days: number
  used_leave_days: number
  avatar_url?: string
  metadata?: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface UserWithTeam extends User {
  team?: {
    id: string
    name: string
    description?: string
  }
}

export interface UserProfile {
  id: string
  email: string
  full_name: string
  role: UserRole
  avatar_url?: string
}

export interface Team {
  id: string
  name: string
  description?: string
  team_leader_id: string
  created_at: string
  updated_at: string
}

export type LeaveType = 'paid' | 'unpaid' | 'sick' | 'maternity' | 'paternity' | 'emergency'
export type LeaveStatus = 'pending' | 'approved' | 'rejected'

export interface LeaveRequest {
  id: string
  user_id: string
  type: LeaveType
  start_date: string
  end_date: string
  working_days: number
  status: LeaveStatus
  approver_id?: string
  approved_at?: string
  note?: string
  rejection_reason?: string
  attachments?: LeaveAttachment[]
  created_at: string
  updated_at: string
  metadata?: Record<string, unknown>
  user?: UserProfile
  approver?: UserProfile
}

export interface LeaveAttachment {
  id: string
  originalName: string
  fileName: string
  url: string
  size: number
  type: string
  uploadedAt: string
}

export interface SickNote {
  id: string
  user_id: string
  file_url: string
  start_date: string
  end_date: string
  created_at: string
  updated_at: string
  metadata?: Record<string, unknown>
  user?: User
}

export interface DashboardStats {
  total_employees: number
  pending_requests: number
  approved_requests_this_month: number
  employees_on_leave_today: number
  leave_balance_total: number
}

export interface Holiday {
  id?: string
  name: string
  local_name?: string
  date: string
  year: number
  country_code: string
  holiday_type?: string
  is_fixed?: boolean
  is_global?: boolean
  created_by?: string
  created_at?: string
  updated_at?: string
  metadata?: Record<string, unknown>
}

export interface NagerDateHoliday {
  date: string
  localName: string
  name: string
  countryCode: string
  fixed: boolean
  global: boolean
  counties?: string[] | null
  launchYear?: number | null
  types?: string[]
}