import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

// This endpoint can be called by a cron job or edge function
// to automatically check and perform yearly resets
export async function POST(request: NextRequest) {
  try {
    // Verify the request is authorized (you might want to add a secret key check)
    const authHeader = request.headers.get('authorization')
    const expectedKey = process.env.CRON_SECRET_KEY // Set this in your .env

    // Optional: Add security for automated calls
    if (expectedKey && authHeader !== `Bearer ${expectedKey}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Call the check and perform yearly reset function
    const { data, error } = await supabase.rpc('check_and_perform_yearly_reset')

    if (error) {
      console.error('Yearly reset check error:', error)
      return NextResponse.json({
        error: 'Failed to check/perform yearly reset',
        details: error.message
      }, { status: 500 })
    }

    // Log the result for monitoring
    console.log('Yearly reset check result:', data)

    // If resets were performed, send notifications (optional)
    if (data?.reset_count > 0) {
      // You could trigger email notifications here
      console.log(`Reset ${data.reset_count} user balances for year ${data.year}`)
    }

    return NextResponse.json({
      success: true,
      ...data,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    console.error('Yearly reset error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET endpoint to check the status without performing reset
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const currentYear = new Date().getFullYear()

    // Check how many users need reset
    const { data: usersNeedingReset, error } = await supabase
      .from('profiles')
      .select('id, full_name, current_year')
      .lt('current_year', currentYear)

    if (error) {
      console.error('Check status error:', error)
      return NextResponse.json({ error: 'Failed to check reset status' }, { status: 500 })
    }

    return NextResponse.json({
      currentYear,
      usersNeedingReset: usersNeedingReset?.length || 0,
      users: usersNeedingReset || []
    })
  } catch (error) {
    console.error('Status check error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}