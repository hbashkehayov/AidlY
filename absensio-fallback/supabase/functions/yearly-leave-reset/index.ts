import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { method } = req
    const url = new URL(req.url)
    const action = url.searchParams.get('action') || 'check'

    // Parse request body if it exists
    let body: any = {}
    if (req.body) {
      try {
        body = await req.json()
      } catch {
        body = {}
      }
    }

    const currentYear = new Date().getFullYear()
    const currentDate = new Date().toISOString()

    if (method === 'GET' || action === 'check') {
      // Check which users need yearly reset
      console.log('Checking users needing yearly reset...')

      // Get all profiles
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, annual_leave_days, used_leave_days, created_at, updated_at')

      if (error) throw error

      // Check who has been reset this year by looking for yearly reset entries
      const { data: auditRecords } = await supabase
        .from('leave_balance_audit')
        .select('user_id, created_at')
        .like('change_reason', `%Yearly reset ${currentYear}%`)

      const resetUserIds = new Set(auditRecords?.map(r => r.user_id) || [])

      // Find users who haven't been reset this year
      const usersNeedingReset = profiles?.filter(p => !resetUserIds.has(p.id)) || []

      return new Response(
        JSON.stringify({
          currentYear,
          totalUsers: profiles?.length || 0,
          usersNeedingReset: usersNeedingReset.length,
          resetCompleted: resetUserIds.size,
          users: usersNeedingReset.map(u => ({
            id: u.id,
            email: u.email,
            name: u.full_name,
            currentBalance: (u.annual_leave_days || 0) - (u.used_leave_days || 0)
          }))
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        }
      )
    }

    if (method === 'POST' && (action === 'reset' || action === 'perform')) {
      // Perform yearly reset
      console.log('Performing yearly reset...')

      const {
        userId = null,
        carryForwardDays = 5,
        resetBy = null,
        forceReset = false
      } = body

      let resetCount = 0
      let errors: any[] = []
      let results: any[] = []

      // Determine which users to reset
      let usersToReset: any[] = []

      if (userId) {
        // Reset specific user
        const { data: user, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .single()

        if (error) throw new Error(`User not found: ${userId}`)
        usersToReset = [user]
      } else {
        // Reset all users who haven't been reset this year
        const { data: profiles, error } = await supabase
          .from('profiles')
          .select('*')

        if (error) throw error

        // Check who has already been reset
        if (!forceReset) {
          const { data: auditRecords } = await supabase
            .from('leave_balance_audit')
            .select('user_id')
            .like('change_reason', `%Yearly reset ${currentYear}%`)

          const resetUserIds = new Set(auditRecords?.map(r => r.user_id) || [])
          usersToReset = profiles?.filter(p => !resetUserIds.has(p.id)) || []
        } else {
          usersToReset = profiles || []
        }
      }

      // Process each user
      for (const user of usersToReset) {
        try {
          // Calculate previous year's used days
          const previousYear = currentYear - 1
          const startOfPreviousYear = `${previousYear}-01-01`
          const endOfPreviousYear = `${previousYear}-12-31`

          const { data: previousYearRequests, error: reqError } = await supabase
            .from('leave_requests')
            .select('working_days')
            .eq('user_id', user.id)
            .eq('status', 'approved')
            .eq('type', 'paid')
            .gte('start_date', startOfPreviousYear)
            .lte('start_date', endOfPreviousYear)

          if (reqError) {
            console.error(`Error fetching requests for user ${user.id}:`, reqError)
          }

          const previousYearUsed = previousYearRequests?.reduce((sum, req) =>
            sum + (req.working_days || 0), 0) || 0

          // Calculate remaining days from previous year
          const previousBalance = (user.annual_leave_days || 0) - previousYearUsed
          const actualCarryForward = Math.min(Math.max(0, previousBalance), carryForwardDays)

          // Current used days
          const currentUsedDays = user.used_leave_days || 0

          // Create audit record for the reset
          const auditData = {
            user_id: user.id,
            old_value: currentUsedDays.toString(),
            new_value: '0',
            change_reason: `Yearly reset ${currentYear} - Previous year used: ${previousYearUsed}, Carried forward: ${actualCarryForward} days`,
            changed_by: resetBy || 'system'
          }

          const { error: auditError } = await supabase
            .from('leave_balance_audit')
            .insert(auditData)

          if (auditError) {
            console.error(`Audit insert error for user ${user.id}:`, auditError)
            errors.push({ userId: user.id, error: auditError.message })
            continue
          }

          // Reset user's used days for the new year
          const { error: updateError } = await supabase
            .from('profiles')
            .update({
              used_leave_days: 0,
              updated_at: currentDate
            })
            .eq('id', user.id)

          if (updateError) {
            console.error(`Profile update error for user ${user.id}:`, updateError)
            errors.push({ userId: user.id, error: updateError.message })
            continue
          }

          // If carry forward is enabled, add it to their balance
          if (actualCarryForward > 0) {
            // Create another audit entry for carry forward addition
            const carryForwardAudit = {
              user_id: user.id,
              old_value: (user.annual_leave_days || 0).toString(),
              new_value: ((user.annual_leave_days || 0) + actualCarryForward).toString(),
              change_reason: `Carry forward from ${previousYear} - Added ${actualCarryForward} days`,
              changed_by: resetBy || 'system'
            }

            await supabase
              .from('leave_balance_audit')
              .insert(carryForwardAudit)

            // Update the annual leave days with carry forward
            await supabase
              .from('profiles')
              .update({
                annual_leave_days: (user.annual_leave_days || 0) + actualCarryForward
              })
              .eq('id', user.id)
          }

          resetCount++
          results.push({
            userId: user.id,
            email: user.email,
            name: user.full_name,
            previousYearUsed,
            carryForward: actualCarryForward,
            oldBalance: currentUsedDays,
            newBalance: (user.annual_leave_days || 0) + actualCarryForward
          })

        } catch (userError: any) {
          console.error(`Error processing user ${user.id}:`, userError)
          errors.push({ userId: user.id, error: userError.message })
        }
      }

      return new Response(
        JSON.stringify({
          success: resetCount > 0,
          currentYear,
          resetCount,
          totalProcessed: usersToReset.length,
          results: results.slice(0, 10), // Limit results for response size
          errors: errors.length > 0 ? errors : undefined,
          message: `Successfully reset ${resetCount} user(s) for year ${currentYear}`
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        }
      )
    }

    // Invalid request
    return new Response(
      JSON.stringify({
        error: 'Invalid request. Use GET to check status or POST with action=reset to perform reset.'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    )

  } catch (error: any) {
    console.error('Edge function error:', error)
    return new Response(
      JSON.stringify({
        error: error.message || 'An unexpected error occurred',
        details: error.toString()
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    )
  }
})