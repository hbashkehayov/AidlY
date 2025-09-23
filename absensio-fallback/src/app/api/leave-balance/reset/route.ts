import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user is admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Only admins can reset leave balances' }, { status: 403 })
    }

    const body = await request.json()
    const { userId, carryForwardDays = 0 } = body

    // Call the database function to reset balance
    const { data, error } = await supabase.rpc('reset_yearly_leave_balance', {
      p_user_id: userId || null, // null means reset all users
      p_carry_forward_days: carryForwardDays,
      p_reset_by: user.id
    })

    if (error) {
      console.error('Reset error:', error)
      return NextResponse.json({ error: 'Failed to reset leave balance' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data,
      message: userId ? 'User balance reset successfully' : 'All user balances reset successfully'
    })
  } catch (error) {
    console.error('Reset balance error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET endpoint to check if reset is needed
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get user's current year status
    const { data: profile } = await supabase
      .from('profiles')
      .select('current_year, annual_leave_days, carry_forward_days, used_leave_days')
      .eq('id', user.id)
      .single()

    const currentYear = new Date().getFullYear()
    const needsReset = profile?.current_year < currentYear

    // Calculate current balance using the database function
    const { data: calculatedUsedDays } = await supabase.rpc('calculate_used_leave_days', {
      p_user_id: user.id,
      p_year: currentYear
    })

    return NextResponse.json({
      currentYear,
      userYear: profile?.current_year || currentYear,
      needsReset,
      balance: {
        annual: profile?.annual_leave_days || 0,
        carryForward: profile?.carry_forward_days || 0,
        used: calculatedUsedDays || 0,
        remaining: (profile?.annual_leave_days || 0) + (profile?.carry_forward_days || 0) - (calculatedUsedDays || 0)
      }
    })
  } catch (error) {
    console.error('Check balance error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}