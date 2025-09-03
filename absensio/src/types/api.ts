import type { Database } from './database'

// Database table types
export type Profile = Database['public']['Tables']['profiles']['Row']
export type Team = Database['public']['Tables']['teams']['Row']
export type LeaveRequest = Database['public']['Tables']['leave_requests']['Row']
export type SickNote = Database['public']['Tables']['sick_notes']['Row']
export type Attendance = Database['public']['Tables']['attendance']['Row']
export type EmailLog = Database['public']['Tables']['email_logs']['Row']
export type Schedule = Database['public']['Tables']['schedules']['Row']

// Insert types
export type ProfileInsert = Database['public']['Tables']['profiles']['Insert']
export type TeamInsert = Database['public']['Tables']['teams']['Insert']
export type LeaveRequestInsert = Database['public']['Tables']['leave_requests']['Insert']
export type SickNoteInsert = Database['public']['Tables']['sick_notes']['Insert']
export type AttendanceInsert = Database['public']['Tables']['attendance']['Insert']
export type EmailLogInsert = Database['public']['Tables']['email_logs']['Insert']
export type ScheduleInsert = Database['public']['Tables']['schedules']['Insert']

// Update types
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update']
export type TeamUpdate = Database['public']['Tables']['teams']['Update']
export type LeaveRequestUpdate = Database['public']['Tables']['leave_requests']['Update']
export type SickNoteUpdate = Database['public']['Tables']['sick_notes']['Update']
export type AttendanceUpdate = Database['public']['Tables']['attendance']['Update']
export type EmailLogUpdate = Database['public']['Tables']['email_logs']['Update']
export type ScheduleUpdate = Database['public']['Tables']['schedules']['Update']

// Enum types
export type UserRole = Database['public']['Enums']['user_role']
export type LeaveType = Database['public']['Enums']['leave_type']
export type RequestStatus = Database['public']['Enums']['request_status']
export type AttendanceStatus = Database['public']['Enums']['attendance_status']

// Extended types with relations
export interface ProfileWithTeam extends Profile {
  team?: Team & {
    team_leader?: Pick<Profile, 'full_name'>
  }
}

export interface TeamWithLeader extends Team {
  team_leader?: Pick<Profile, 'id' | 'full_name' | 'email' | 'role'>
}

export interface TeamWithMembers extends TeamWithLeader {
  members?: ProfileWithTeam[]
}

export interface LeaveRequestWithProfile extends LeaveRequest {
  profiles?: Pick<Profile, 'full_name' | 'email' | 'team_id'>
  approver?: Pick<Profile, 'full_name' | 'email'>
}

export interface ProfileWithStats extends ProfileWithTeam {
  stats: {
    available_leave_days: number
    leave_balance_percentage: number
    total_requests: number
    pending_requests: number
    approved_requests: number
  }
}

// API Response types
export interface ApiResponse<T = unknown> {
  data?: T
  error?: string
  message?: string
}

export interface ApiError {
  error: string
}

// Bulk operation types
export interface BulkOperationRequest {
  action: 'update_role' | 'update_team' | 'update_leave_days' | 'deactivate' | 'reactivate'
  user_ids: string[]
  data?: {
    role?: UserRole
    team_id?: string
    annual_leave_days?: number
    used_leave_days?: number
  }
}

export interface BulkOperationResult {
  succeeded: Array<{
    user_id: string
    user_name: string
    changes: Record<string, unknown>
  }>
  failed: Array<{
    user_id: string
    error: string
  }>
  summary: {
    total: number
    succeeded: number
    failed: number
  }
}

// Report types
export interface ReportData {
  user: ProfileWithTeam
  attendanceRecords: Attendance[]
  leaveRequests: LeaveRequestWithProfile[]
  stats: {
    total_days: number
    present_days: number
    absent_days: number
    late_days: number
    leave_days: number
    attendance_percentage: number
  }
}

// Team move operation
export interface TeamMoveResult {
  user: Profile
  source_team: Team | null
  target_team: Team | null
  warnings: string[]
}

// Email types
export interface EmailTemplate {
  type: 'welcome' | 'passwordReset' | 'attendanceReminder' | 'monthlyReport' | 'leaveApproved' | 'leaveRejected'
  to: string | string[]
  data: Record<string, unknown>
}