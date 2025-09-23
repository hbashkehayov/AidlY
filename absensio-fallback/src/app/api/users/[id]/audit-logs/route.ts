import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/auth'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const currentUser = await getCurrentUser()

    if (!currentUser || !['admin', 'accountant'].includes(currentUser.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get leave request history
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
      .eq('user_id', id)
      .order('created_at', { ascending: false })

    if (leaveError) {
      console.error('Error fetching leave requests:', leaveError)
      return NextResponse.json({ error: 'Failed to fetch leave history' }, { status: 500 })
    }

    // Get leave balance history
    const { data: balanceHistory, error: balanceError } = await supabase
      .from('leave_balance_history')
      .select(`
        id,
        year,
        annual_leave_days,
        used_leave_days,
        carry_forward_days,
        final_balance,
        reset_date,
        reset_type,
        reset_by:profiles!leave_balance_history_reset_by_fkey(full_name, email)
      `)
      .eq('user_id', id)
      .order('reset_date', { ascending: false })

    if (balanceError) {
      console.error('Error fetching balance history:', balanceError)
      return NextResponse.json({ error: 'Failed to fetch balance history' }, { status: 500 })
    }

    // Get sick notes
    const { data: sickNotes, error: sickError } = await supabase
      .from('sick_notes')
      .select(`
        id,
        file_url,
        original_filename,
        start_date,
        end_date,
        created_at,
        leave_request_id
      `)
      .eq('user_id', id)
      .order('created_at', { ascending: false })

    if (sickError) {
      console.error('Error fetching sick notes:', sickError)
      return NextResponse.json({ error: 'Failed to fetch sick notes' }, { status: 500 })
    }

    return NextResponse.json({
      leaveRequests: leaveRequests || [],
      balanceHistory: balanceHistory || [],
      sickNotes: sickNotes || []
    })
  } catch (error) {
    console.error('Error in GET /api/users/[id]/audit-logs:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}