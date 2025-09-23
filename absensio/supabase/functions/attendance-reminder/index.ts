import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get current time
    const now = new Date()
    const currentHour = now.getHours()
    const today = now.toISOString().split('T')[0]

    // Only send reminders during work hours (9 AM)
    if (currentHour !== 9) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Not the scheduled time for attendance reminders',
          currentHour
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200 
        }
      )
    }

    // Check if today is a workday (Monday to Friday)
    const dayOfWeek = now.getDay()
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'No reminders on weekends'
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200 
        }
      )
    }

    // Get all active employees who are not on leave today
    const { data: employees, error: employeesError } = await supabase
      .from('profiles')
      .select('id, email, full_name')
      .eq('is_active', true)

    if (employeesError) {
      throw employeesError
    }

    // Get employees who are on leave today
    const { data: onLeaveToday } = await supabase
      .from('leave_requests')
      .select('user_id')
      .eq('status', 'approved')
      .lte('start_date', today)
      .gte('end_date', today)

    const onLeaveUserIds = new Set((onLeaveToday || []).map(l => l.user_id))

    // Filter out employees who are on leave
    const activeEmployees = (employees || []).filter(e => !onLeaveUserIds.has(e.id))

    // Check who hasn't marked attendance yet today
    const { data: attendanceToday } = await supabase
      .from('attendance')
      .select('user_id')
      .eq('date', today)
      .not('clock_in', 'is', null)

    const markedAttendanceUserIds = new Set((attendanceToday || []).map(a => a.user_id))

    // Send reminders to employees who haven't marked attendance
    const emailPromises = activeEmployees
      .filter(e => !markedAttendanceUserIds.has(e.id))
      .map(async (employee) => {
        const emailData = {
          template: 'attendanceReminder',
          to: employee.email,
          data: {
            name: employee.full_name || employee.email
          }
        }

        const response = await fetch(`${supabaseUrl}/functions/v1/send-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${supabaseServiceKey}`
          },
          body: JSON.stringify(emailData)
        })

        if (!response.ok) {
          console.error(`Failed to send reminder to ${employee.email}:`, await response.text())
        }

        return response
      })

    await Promise.all(emailPromises)

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Sent ${emailPromises.length} attendance reminders`,
        totalEmployees: employees?.length,
        onLeave: onLeaveUserIds.size,
        alreadyMarked: markedAttendanceUserIds.size
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    console.error('Error in attendance-reminder:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})