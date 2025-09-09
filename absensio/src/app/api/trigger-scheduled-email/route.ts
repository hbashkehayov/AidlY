import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    
    // Check if user is admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Only admins can trigger scheduled emails' }, { status: 403 })
    }

    const body = await request.json()
    const { jobName } = body

    // Map job names to Supabase Edge Function URLs
    const functionMap: Record<string, string> = {
      'daily-absence-report': '/daily-absence-report',
      'upcoming-leave-reminder': '/upcoming-leave-reminder',
      'leave-ending-reminder': '/leave-ending-reminder',
      'leave-expiring-reminder': '/leave-expiring-reminder',
      'monthly-report': '/monthly-report',
      'attendance-reminder': '/attendance-reminder'
    }

    if (!functionMap[jobName]) {
      return NextResponse.json({ error: 'Invalid job name' }, { status: 400 })
    }

    // Call the Supabase Edge Function
    const functionUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1${functionMap[jobName]}`
    
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({})
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Failed to trigger function: ${error}`)
    }

    const result = await response.json()

    // Log the manual trigger
    await supabase
      .from('email_logs')
      .insert({
        to: 'manual-trigger',
        subject: `Manual trigger: ${jobName}`,
        template: jobName,
        status: 'triggered',
        metadata: { 
          triggeredBy: user.id,
          result
        }
      })

    return NextResponse.json({
      success: true,
      message: `Successfully triggered ${jobName}`,
      result
    })

  } catch (error: any) {
    console.error('Error triggering scheduled email:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to trigger scheduled email' },
      { status: 500 }
    )
  }
}