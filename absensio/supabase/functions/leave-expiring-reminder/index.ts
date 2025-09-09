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

    // Check if we're in the last 30 days of the year
    const today = new Date()
    const yearEnd = new Date(today.getFullYear(), 11, 31) // December 31st
    const daysUntilYearEnd = Math.floor((yearEnd.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

    // Only send reminders if we're within 30 days of year end
    if (daysUntilYearEnd > 30) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Not within reminder period (30 days before year end)',
          daysUntilYearEnd
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200 
        }
      )
    }

    // Get all employees with unused leave days
    const { data: employees, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, annual_leave_days, used_leave_days')
      .gt('annual_leave_days', 'used_leave_days') // Has unused days

    if (error) {
      throw error
    }

    // Send reminders to employees with unused leave
    const emailPromises = (employees || []).map(async (employee) => {
      const unusedDays = employee.annual_leave_days - employee.used_leave_days

      // Only send reminder if they have significant unused leave (>= 3 days)
      if (unusedDays >= 3) {
        const emailData = {
          template: 'leaveExpiringReminder',
          to: employee.email,
          data: {
            employeeName: employee.full_name || employee.email,
            daysRemaining: daysUntilYearEnd,
            unusedDays: unusedDays,
            yearEnd: yearEnd.toLocaleDateString('bg-BG')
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
      }
    })

    const sentReminders = emailPromises.filter(p => p !== undefined)
    await Promise.all(sentReminders)

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Sent ${sentReminders.length} leave expiry reminders`,
        daysUntilYearEnd
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    console.error('Error in leave-expiring-reminder:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})