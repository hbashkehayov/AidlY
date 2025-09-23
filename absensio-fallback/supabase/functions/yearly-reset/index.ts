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
    // Create Supabase client with service role key for admin access
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })

    // Call the scheduled_yearly_reset function
    const { data, error } = await supabase.rpc('scheduled_yearly_reset')

    if (error) {
      throw error
    }

    console.log('Yearly reset check completed:', data)

    // If users were reset, you could send notifications here
    if (data?.reset_count > 0) {
      console.log(`Successfully reset ${data.reset_count} user(s) for year ${data.year}`)

      // Optional: Send email notifications to admins
      // await sendAdminNotification(data)
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Yearly reset check completed',
        ...data
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    )
  } catch (error) {
    console.error('Error in yearly reset function:', error)

    return new Response(
      JSON.stringify({
        success: false,
        error: error.message
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    )
  }
})

// This function can be scheduled to run daily at midnight using Supabase Cron Jobs:
// Schedule: 0 0 * * * (runs at midnight every day)
// Or just on January 1st: 0 0 1 1 * (runs at midnight on January 1st)