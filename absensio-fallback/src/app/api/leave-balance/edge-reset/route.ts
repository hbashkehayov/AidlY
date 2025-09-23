import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

// Simplified API endpoint that calls the Edge Function
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Get Edge Function URL from environment or construct it
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/yearly-leave-reset?action=check`

    // Make request to Edge Function
    const response = await fetch(edgeFunctionUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
    })

    const data = await response.json()

    if (!response.ok) {
      return NextResponse.json(
        { error: data.error || 'Failed to check reset status' },
        { status: response.status }
      )
    }

    return NextResponse.json(data)
  } catch (error: any) {
    console.error('Edge reset check error:', error)
    return NextResponse.json(
      { error: 'Failed to check yearly reset status', details: error.message },
      { status: 500 }
    )
  }
}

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

    const isAdmin = profile?.role === 'admin'

    // Parse request body
    const body = await request.json().catch(() => ({}))
    const { userId, carryForwardDays = 5, forceReset = false } = body

    // Non-admins can only check their own balance
    if (!isAdmin && userId && userId !== user.id) {
      return NextResponse.json(
        { error: 'You can only reset your own balance' },
        { status: 403 }
      )
    }

    // Get Edge Function URL
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/yearly-leave-reset?action=reset`

    // Prepare request body
    const resetBody = {
      userId: !isAdmin ? user.id : userId,
      carryForwardDays,
      forceReset,
      resetBy: user.id,
    }

    // Make request to Edge Function
    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(resetBody),
    })

    const data = await response.json()

    if (!response.ok) {
      return NextResponse.json(
        { error: data.error || 'Failed to perform reset' },
        { status: response.status }
      )
    }

    return NextResponse.json(data)
  } catch (error: any) {
    console.error('Edge reset error:', error)
    return NextResponse.json(
      { error: 'Failed to perform yearly reset', details: error.message },
      { status: 500 }
    )
  }
}