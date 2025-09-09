import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get today's date
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]
    const todayFormatted = today.toLocaleDateString('bg-BG', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    })

    // Get all employees who are absent today
    const { data: absentEmployees, error: absentError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email, team_id),
        teams!inner(name)
      `)
      .eq('status', 'approved')
      .lte('start_date', todayStr)
      .gte('end_date', todayStr)

    if (absentError) {
      throw absentError
    }

    // Format absent employees data
    const formattedAbsentees = (absentEmployees || []).map(leave => ({
      name: leave.profiles?.full_name || leave.profiles?.email || 'Unknown',
      team: leave.teams?.name || 'No Team',
      type: leave.type === 'paid' ? 'Платен отпуск' : 
            leave.type === 'unpaid' ? 'Неплатен отпуск' : 'Болничен',
      returnDate: leave.end_date
    }))

    // Get all managers (admins and team leaders) to send reports to
    const { data: managers, error: managersError } = await supabase
      .from('profiles')
      .select('email, full_name, role')
      .in('role', ['admin', 'team_leader'])

    if (managersError) {
      throw managersError
    }

    // Send daily report to each manager
    const emailPromises = (managers || []).map(async (manager) => {
      const emailData = {
        template: 'dailyAbsenceReport',
        to: manager.email,
        data: {
          recipientName: manager.full_name || manager.email,
          date: todayFormatted,
          absentEmployees: formattedAbsentees,
          totalAbsent: formattedAbsentees.length
        }
      }

      // Call the send-email API
      const response = await fetch(`${supabaseUrl}/functions/v1/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${supabaseServiceKey}`
        },
        body: JSON.stringify(emailData)
      })

      if (!response.ok) {
        console.error(`Failed to send email to ${manager.email}:`, await response.text())
      }

      return response
    })

    await Promise.all(emailPromises)

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Daily absence report sent to ${managers?.length || 0} managers`,
        absentCount: formattedAbsentees.length
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    console.error('Error in daily-absence-report function:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})