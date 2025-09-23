// Extended types for better type safety
export interface LeaveRequestWithProfile {
  id: string
  user_id: string
  type: 'paid' | 'unpaid' | 'sick'
  start_date: string
  end_date: string
  status: 'pending' | 'approved' | 'rejected'
  approver_id: string | null
  approved_at: string | null
  note: string | null
  rejection_reason: string | null
  created_at: string
  updated_at: string
  profiles: {
    full_name: string
    email: string
    team_id: string | null
    annual_leave_days: number
    used_leave_days: number
  } | null
  approver?: {
    full_name: string
    email: string
  } | null
}

export interface TeamWithMembers {
  id: string
  name: string
  description: string | null
  team_leader_id: string | null
  max_on_leave: number
  created_at: string
  updated_at: string
  team_leader?: {
    id: string
    full_name: string
    email: string
  } | null
  members?: {
    id: string
    full_name: string
    email: string
    role: 'admin' | 'employee' | 'team_leader' | 'accountant'
    annual_leave_days: number
    used_leave_days: number
  }[] | null
}

export interface ProfileWithTeam {
  id: string
  email: string
  full_name: string | null
  role: 'admin' | 'employee' | 'team_leader' | 'accountant'
  team_id: string | null
  annual_leave_days: number
  used_leave_days: number
  metadata: any
  created_at: string
  updated_at: string
  team?: {
    id: string
    name: string
    team_leader?: {
      full_name: string
    } | null
  } | null
}