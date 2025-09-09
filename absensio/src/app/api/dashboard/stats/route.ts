import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get dashboard statistics
    const [
      { count: totalEmployees },
      { count: pendingRequests },
      { data: currentAbsences }
    ] = await Promise.all([
      supabase.from('profiles').select('*', { count: 'exact', head: true }),
      supabase.from('leave_requests').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase
        .from('leave_requests')
        .select('*')
        .eq('status', 'approved')
        .lte('start_date', new Date().toISOString().split('T')[0])
        .gte('end_date', new Date().toISOString().split('T')[0])
    ])

    const stats = {
      totalEmployees: totalEmployees || 0,
      pendingRequests: pendingRequests || 0,
      employeesOnLeave: currentAbsences?.length || 0,
      lastUpdated: Date.now()
    }

    return NextResponse.json({ data: stats })
  } catch (error) {
    console.error('Error fetching dashboard stats:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}