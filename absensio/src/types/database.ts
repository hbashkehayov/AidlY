export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string
          full_name: string | null
          role: 'admin' | 'employee' | 'team_leader' | 'accountant'
          team_id: string | null
          annual_leave_days: number
          used_leave_days: number
          metadata: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          full_name?: string | null
          role?: 'admin' | 'employee' | 'team_leader' | 'accountant'
          team_id?: string | null
          annual_leave_days?: number
          used_leave_days?: number
          metadata?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          full_name?: string | null
          role?: 'admin' | 'employee' | 'team_leader' | 'accountant'
          team_id?: string | null
          annual_leave_days?: number
          used_leave_days?: number
          metadata?: Json | null
          created_at?: string
          updated_at?: string
        }
      }
      teams: {
        Row: {
          id: string
          name: string
          description: string | null
          team_leader_id: string | null
          max_on_leave: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          description?: string | null
          team_leader_id?: string | null
          max_on_leave?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string | null
          team_leader_id?: string | null
          max_on_leave?: number
          created_at?: string
          updated_at?: string
        }
      }
      leave_requests: {
        Row: {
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
        }
        Insert: {
          id?: string
          user_id: string
          type: 'paid' | 'unpaid' | 'sick'
          start_date: string
          end_date: string
          status?: 'pending' | 'approved' | 'rejected'
          approver_id?: string | null
          approved_at?: string | null
          note?: string | null
          rejection_reason?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          type?: 'paid' | 'unpaid' | 'sick'
          start_date?: string
          end_date?: string
          status?: 'pending' | 'approved' | 'rejected'
          approver_id?: string | null
          approved_at?: string | null
          note?: string | null
          rejection_reason?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      sick_notes: {
        Row: {
          id: string
          user_id: string
          file_url: string
          start_date: string
          end_date: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          file_url: string
          start_date: string
          end_date: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          file_url?: string
          start_date?: string
          end_date?: string
          created_at?: string
          updated_at?: string
        }
      }
      attendance: {
        Row: {
          id: string
          user_id: string
          date: string
          check_in: string | null
          check_out: string | null
          status: 'present' | 'absent' | 'late' | 'leave'
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          date: string
          check_in?: string | null
          check_out?: string | null
          status: 'present' | 'absent' | 'late' | 'leave'
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          check_in?: string | null
          check_out?: string | null
          status?: 'present' | 'absent' | 'late' | 'leave'
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      email_logs: {
        Row: {
          id: string
          to: string
          subject: string
          template: string | null
          status: string
          resend_id: string | null
          metadata: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          to: string
          subject: string
          template?: string | null
          status: string
          resend_id?: string | null
          metadata?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          to?: string
          subject?: string
          template?: string | null
          status?: string
          resend_id?: string | null
          metadata?: Json | null
          created_at?: string
        }
      }
      schedules: {
        Row: {
          id: string
          user_id: string
          day_of_week: number
          start_time: string
          end_time: string
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          day_of_week: number
          start_time: string
          end_time: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          day_of_week?: number
          start_time?: string
          end_time?: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      check_team_leave_limit: {
        Args: {
          p_team_id: string
          p_start_date: string
          p_end_date: string
          p_exclude_user_id?: string
        }
        Returns: number
      }
    }
    Enums: {
      user_role: 'admin' | 'employee' | 'team_leader' | 'accountant'
      leave_type: 'paid' | 'unpaid' | 'sick'
      request_status: 'pending' | 'approved' | 'rejected'
      attendance_status: 'present' | 'absent' | 'late' | 'leave'
    }
  }
}