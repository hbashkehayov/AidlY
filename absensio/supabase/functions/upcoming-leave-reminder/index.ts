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

    // Get leaves starting in 3 days
    const threeDaysFromNow = new Date()
    threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3)
    const targetDate = threeDaysFromNow.toISOString().split('T')[0]

    // Get all approved leaves starting in 3 days
    const { data: upcomingLeaves, error } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email, team_id),
        teams!inner(team_leader_id)
      `)
      .eq('status', 'approved')
      .eq('start_date', targetDate)

    if (error) {
      throw error
    }

    // Group leaves by team leader
    const leavesByTeamLeader = new Map()
    
    for (const leave of upcomingLeaves || []) {
      const teamLeaderId = leave.teams?.team_leader_id
      if (teamLeaderId) {
        if (!leavesByTeamLeader.has(teamLeaderId)) {
          leavesByTeamLeader.set(teamLeaderId, [])
        }
        leavesByTeamLeader.get(teamLeaderId).push(leave)
      }
    }

    // Send reminders to team leaders
    const emailPromises = []
    
    for (const [teamLeaderId, leaves] of leavesByTeamLeader) {
      // Get team leader details
      const { data: teamLeader } = await supabase
        .from('profiles')
        .select('email, full_name')
        .eq('id', teamLeaderId)
        .single()

      if (teamLeader) {
        for (const leave of leaves) {
          const emailData = {
            template: 'upcomingLeaveReminder',
            to: teamLeader.email,
            data: {
              teamLeaderName: teamLeader.full_name || 'Team Leader',
              employeeName: leave.profiles?.full_name || leave.profiles?.email || 'Employee',
              type: leave.type,
              startDate: leave.start_date,
              endDate: leave.end_date,
              daysUntil: 3
            }
          }

          const response = fetch(`${supabaseUrl}/functions/v1/send-email`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${supabaseServiceKey}`
            },
            body: JSON.stringify(emailData)
          })

          emailPromises.push(response)
        }
      }
    }

    // Also send to all admins
    const { data: admins } = await supabase
      .from('profiles')
      .select('email, full_name')
      .eq('role', 'admin')

    for (const admin of admins || []) {
      for (const leave of upcomingLeaves || []) {
        const emailData = {
          template: 'upcomingLeaveReminder',
          to: admin.email,
          data: {
            teamLeaderName: admin.full_name || 'Administrator',
            employeeName: leave.profiles?.full_name || leave.profiles?.email || 'Employee',
            type: leave.type,
            startDate: leave.start_date,
            endDate: leave.end_date,
            daysUntil: 3
          }
        }

        const response = fetch(`${supabaseUrl}/functions/v1/send-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${supabaseServiceKey}`
          },
          body: JSON.stringify(emailData)
        })

        emailPromises.push(response)
      }
    }

    await Promise.all(emailPromises)

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Sent ${emailPromises.length} upcoming leave reminders`,
        upcomingLeaves: upcomingLeaves?.length || 0
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    console.error('Error in upcoming-leave-reminder:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})