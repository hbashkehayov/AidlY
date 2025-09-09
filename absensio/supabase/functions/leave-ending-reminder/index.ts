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

    // Get leaves ending tomorrow
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowStr = tomorrow.toISOString().split('T')[0]

    // Get all approved leaves ending tomorrow
    const { data: endingLeaves, error } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email)
      `)
      .eq('status', 'approved')
      .eq('end_date', tomorrowStr)

    if (error) {
      throw error
    }

    // Send reminders to employees
    const emailPromises = (endingLeaves || []).map(async (leave) => {
      // Calculate return date (day after leave ends)
      const returnDate = new Date(leave.end_date)
      returnDate.setDate(returnDate.getDate() + 1)
      const returnDateStr = returnDate.toISOString().split('T')[0]

      const emailData = {
        template: 'leaveEndingReminder',
        to: leave.profiles?.email,
        data: {
          employeeName: leave.profiles?.full_name || leave.profiles?.email || 'Employee',
          type: leave.type,
          endDate: leave.end_date,
          returnDate: returnDateStr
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
        console.error(`Failed to send reminder to ${leave.profiles?.email}:`, await response.text())
      }

      return response
    })

    await Promise.all(emailPromises)

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Sent ${endingLeaves?.length || 0} return to work reminders`
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    console.error('Error in leave-ending-reminder:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})