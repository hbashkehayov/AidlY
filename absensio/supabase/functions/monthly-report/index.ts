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
    const appUrl = Deno.env.get('NEXT_PUBLIC_APP_URL') || 'http://localhost:3000'
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get first day of current month
    const today = new Date()
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)
    const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0)

    // Format dates for query
    const startDate = lastMonth.toISOString().split('T')[0]
    const endDate = lastMonthEnd.toISOString().split('T')[0]

    // Get all employees
    const { data: employees, error: employeesError } = await supabase
      .from('profiles')
      .select('id, email, full_name, annual_leave_days, used_leave_days')

    if (employeesError) {
      throw employeesError
    }

    // Process each employee
    for (const employee of employees || []) {
      // Get leave requests for last month
      const { data: leaveRequests } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('user_id', employee.id)
        .eq('status', 'approved')
        .gte('start_date', startDate)
        .lte('end_date', endDate)

      // Get sick notes for last month
      const { data: sickNotes } = await supabase
        .from('sick_notes')
        .select('*')
        .eq('user_id', employee.id)
        .gte('start_date', startDate)
        .lte('end_date', endDate)

      // Calculate summary statistics
      const stats = {
        totalLeaveDays: leaveRequests?.reduce((sum, req) => {
          const start = new Date(req.start_date)
          const end = new Date(req.end_date)
          const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
          return sum + days
        }, 0) || 0,
        paidLeaveDays: leaveRequests?.filter(r => r.type === 'paid').length || 0,
        unpaidLeaveDays: leaveRequests?.filter(r => r.type === 'unpaid').length || 0,
        sickDays: sickNotes?.length || 0,
        remainingAnnualLeave: employee.annual_leave_days - employee.used_leave_days
      }

      // Generate report URL (link to dashboard with filters)
      const reportUrl = `${appUrl}/reports?user_id=${employee.id}&month=${lastMonth.getMonth() + 1}&year=${lastMonth.getFullYear()}`

      // Send monthly report email
      const emailData = {
        template: 'monthlyReport',
        to: employee.email,
        data: {
          name: employee.full_name || employee.email,
          reportUrl: reportUrl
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
        console.error(`Failed to send monthly report to ${employee.email}:`, await response.text())
      }
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Sent monthly reports to ${employees?.length || 0} employees`,
        month: lastMonth.toLocaleDateString('bg-BG', { month: 'long', year: 'numeric' })
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    console.error('Error in monthly-report:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})