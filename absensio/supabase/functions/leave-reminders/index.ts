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
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // Get current date
    const today = new Date()
    const yearEnd = new Date(today.getFullYear(), 11, 31) // December 31st
    const daysUntilYearEnd = Math.floor((yearEnd.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

    // Check for expiring leave days (notify when 60, 30, and 14 days remaining)
    const reminderThresholds = [60, 30, 14]
    
    if (reminderThresholds.includes(daysUntilYearEnd)) {
      // Get all employees with unused leave days
      const { data: employees, error: employeesError } = await supabase
        .from('profiles')
        .select('id, email, full_name, annual_leave_days, used_leave_days')
        .gt('annual_leave_days', 'used_leave_days')

      if (employeesError) {
        throw new Error(`Failed to fetch employees: ${employeesError.message}`)
      }

      // Send reminders to employees with unused days
      for (const employee of employees || []) {
        const unusedDays = employee.annual_leave_days - employee.used_leave_days
        
        if (unusedDays > 0) {
          // Send email reminder
          await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-email`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${Deno.env.get('SUPABASE_ANON_KEY')}`,
            },
            body: JSON.stringify({
              to: employee.email,
              subject: 'Reminder: Your Annual Leave Days Are Expiring Soon',
              html: generateExpiringLeaveEmail({
                employeeName: employee.full_name || employee.email,
                daysRemaining: daysUntilYearEnd,
                unusedDays,
                yearEnd: yearEnd.toLocaleDateString('bg-BG')
              })
            })
          })

          // Log the reminder
          await supabase
            .from('email_logs')
            .insert({
              to: employee.email,
              subject: 'Leave Expiry Reminder',
              template: 'leave_expiring',
              status: 'sent',
              metadata: {
                unusedDays,
                daysRemaining: daysUntilYearEnd
              }
            })
        }
      }
    }

    // Check for upcoming leaves (3 days before)
    const threeDaysFromNow = new Date()
    threeDaysFromNow.setDate(today.getDate() + 3)
    
    const { data: upcomingLeaves, error: upcomingError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email, team_id),
        teams!inner(id, name, team_leader_id)
      `)
      .eq('status', 'approved')
      .eq('start_date', threeDaysFromNow.toISOString().split('T')[0])

    if (upcomingError) {
      throw new Error(`Failed to fetch upcoming leaves: ${upcomingError.message}`)
    }

    // Send reminders to team leaders
    const teamLeadersNotified = new Set()
    
    for (const leave of upcomingLeaves || []) {
      if (leave.teams?.team_leader_id && !teamLeadersNotified.has(leave.teams.team_leader_id)) {
        // Get team leader info
        const { data: teamLeader } = await supabase
          .from('profiles')
          .select('email, full_name')
          .eq('id', leave.teams.team_leader_id)
          .single()

        if (teamLeader) {
          await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-email`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${Deno.env.get('SUPABASE_ANON_KEY')}`,
            },
            body: JSON.stringify({
              to: teamLeader.email,
              subject: `Upcoming Leave: ${leave.profiles.full_name} starts leave in 3 days`,
              html: generateUpcomingLeaveEmail({
                teamLeaderName: teamLeader.full_name || teamLeader.email,
                employeeName: leave.profiles.full_name || leave.profiles.email,
                type: leave.type,
                startDate: leave.start_date,
                endDate: leave.end_date,
                daysUntil: 3
              })
            })
          })

          teamLeadersNotified.add(leave.teams.team_leader_id)
        }
      }
    }

    // Generate daily absence report
    const { data: todayAbsences } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(full_name, email),
        teams!inner(name)
      `)
      .eq('status', 'approved')
      .lte('start_date', today.toISOString().split('T')[0])
      .gte('end_date', today.toISOString().split('T')[0])

    // Send daily report to admins and accountants
    const { data: recipients } = await supabase
      .from('profiles')
      .select('email, full_name, role')
      .in('role', ['admin', 'accountant'])

    for (const recipient of recipients || []) {
      const absentEmployees = (todayAbsences || []).map(absence => ({
        name: absence.profiles.full_name || absence.profiles.email,
        team: absence.teams?.name || 'N/A',
        type: absence.type === 'paid' ? 'Платен отпуск' : 
              absence.type === 'unpaid' ? 'Неплатен отпуск' : 'Болничен',
        returnDate: absence.end_date
      }))

      await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${Deno.env.get('SUPABASE_ANON_KEY')}`,
        },
        body: JSON.stringify({
          to: recipient.email,
          subject: `Daily Absence Report - ${today.toLocaleDateString('bg-BG')}`,
          html: generateDailyReportEmail({
            recipientName: recipient.full_name || recipient.email,
            date: today.toLocaleDateString('bg-BG'),
            absentEmployees,
            totalAbsent: absentEmployees.length
          })
        })
      })
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Leave reminders processed successfully',
        stats: {
          expiryRemindersChecked: daysUntilYearEnd,
          upcomingLeaves: upcomingLeaves?.length || 0,
          dailyAbsences: todayAbsences?.length || 0
        }
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )
  } catch (error) {
    console.error('Error in leave-reminders function:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    )
  }
})

// Email template functions
function generateExpiringLeaveEmail(data: {
  employeeName: string
  daysRemaining: number
  unusedDays: number
  yearEnd: string
}) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #ffc107;">
        <h1 style="color: #856404; margin: 0;">⏰ Annual Leave Expiring Soon</h1>
      </div>
      
      <p>Hi ${data.employeeName},</p>
      <p>This is a friendly reminder that you have <strong>${data.unusedDays} unused annual leave days</strong> that will expire on ${data.yearEnd}.</p>
      
      <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #ffc107;">Leave Balance Summary:</h3>
        <p><strong>Unused Leave Days:</strong> ${data.unusedDays} days</p>
        <p><strong>Days Until Expiry:</strong> ${data.daysRemaining} days</p>
        <p><strong>Expiry Date:</strong> ${data.yearEnd}</p>
      </div>
      
      <div style="background-color: #e8f4ff; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0;"><strong>Don't lose your leave days!</strong></p>
        <p style="margin-top: 10px;">Plan your time off now to make the most of your remaining annual leave.</p>
      </div>
      
      <a href="${Deno.env.get('NEXT_PUBLIC_APP_URL')}/dashboard/request-leave" 
         style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
        Request Leave Now
      </a>
    </div>
  `
}

function generateUpcomingLeaveEmail(data: {
  teamLeaderName: string
  employeeName: string
  type: string
  startDate: string
  endDate: string
  daysUntil: number
}) {
  const leaveType = data.type === 'paid' ? 'Платен отпуск' : 
                    data.type === 'unpaid' ? 'Неплатен отпуск' : 'Болничен'
  
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #d1ecf1; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #0c5460;">
        <h1 style="color: #0c5460; margin: 0;">📅 Upcoming Team Leave</h1>
      </div>
      
      <p>Hi ${data.teamLeaderName},</p>
      <p>This is a reminder that <strong>${data.employeeName}</strong> will be on leave starting in <strong>${data.daysUntil} days</strong>.</p>
      
      <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #0070f3;">Leave Details:</h3>
        <p><strong>Team Member:</strong> ${data.employeeName}</p>
        <p><strong>Leave Type:</strong> ${leaveType}</p>
        <p><strong>Period:</strong> ${new Date(data.startDate).toLocaleDateString('bg-BG')} - ${new Date(data.endDate).toLocaleDateString('bg-BG')}</p>
      </div>
      
      <a href="${Deno.env.get('NEXT_PUBLIC_APP_URL')}/dashboard/calendar" 
         style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
        View Team Calendar
      </a>
    </div>
  `
}

function generateDailyReportEmail(data: {
  recipientName: string
  date: string
  absentEmployees: Array<{
    name: string
    team: string
    type: string
    returnDate: string
  }>
  totalAbsent: number
}) {
  const tableRows = data.absentEmployees.map(emp => `
    <tr>
      <td style="padding: 8px; border-bottom: 1px solid #eee;">${emp.name}</td>
      <td style="padding: 8px; border-bottom: 1px solid #eee;">${emp.team}</td>
      <td style="padding: 8px; border-bottom: 1px solid #eee;">${emp.type}</td>
      <td style="padding: 8px; border-bottom: 1px solid #eee;">${new Date(emp.returnDate).toLocaleDateString('bg-BG')}</td>
    </tr>
  `).join('')

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #e7f3ff; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
        <h1 style="color: #004085; margin: 0;">📊 Daily Absence Report</h1>
        <p style="margin: 5px 0 0 0; color: #004085;">${data.date}</p>
      </div>
      
      <p>Hi ${data.recipientName},</p>
      <p>Here's today's absence report for your review.</p>
      
      <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #0070f3;">Summary:</h3>
        <p><strong>Total Employees Absent:</strong> ${data.totalAbsent}</p>
      </div>
      
      ${data.absentEmployees.length > 0 ? `
      <div style="margin: 20px 0;">
        <h3 style="color: #333;">Employees Currently Absent:</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background-color: #f0f0f0;">
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Employee</th>
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Team</th>
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Leave Type</th>
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Returns</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
      ` : `
      <div style="background-color: #d4edda; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; color: #155724;">✅ All employees are present today!</p>
      </div>
      `}
      
      <a href="${Deno.env.get('NEXT_PUBLIC_APP_URL')}/dashboard/reports" 
         style="display: inline-block; padding: 12px 24px; background-color: #0070f3; 
                color: white; text-decoration: none; border-radius: 5px; margin-top: 20px;">
        View Full Report
      </a>
    </div>
  `
}