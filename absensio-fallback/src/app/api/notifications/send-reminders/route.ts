import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { EmailService } from '@/lib/email/email-service'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Check if this is a valid scheduled request (you might want to add API key verification)
    const authHeader = request.headers.get('authorization')
    if (!authHeader || authHeader !== `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const today = new Date()
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000)
    const twoDaysLater = new Date(today.getTime() + 2 * 24 * 60 * 60 * 1000)

    const results = {
      expiryReminders: 0,
      upcomingLeaveNotifications: 0,
      errors: []
    }

    // 1. Send leave expiry reminders (for leaves ending tomorrow)
    try {
      const { data: expiringLeaves, error: expiryError } = await supabase
        .from('leave_requests')
        .select(`
          *,
          profiles!leave_requests_user_id_fkey(full_name, email)
        `)
        .eq('status', 'approved')
        .eq('end_date', tomorrow.toISOString().split('T')[0])

      if (expiryError) {
        console.error('Error fetching expiring leaves:', expiryError)
        results.errors.push(`Failed to fetch expiring leaves: ${expiryError.message}`)
      } else if (expiringLeaves && expiringLeaves.length > 0) {
        for (const leave of expiringLeaves) {
          try {
            await EmailService.sendLeaveExpiryReminder({
              id: leave.id,
              type: leave.type,
              start_date: leave.start_date,
              end_date: leave.end_date,
              working_days: leave.working_days,
              status: leave.status,
              reason: leave.reason,
              user: {
                full_name: leave.profiles.full_name,
                email: leave.profiles.email
              }
            })
            results.expiryReminders++
          } catch (emailError) {
            console.error('Error sending expiry reminder:', emailError)
            results.errors.push(`Failed to send expiry reminder to ${leave.profiles.email}`)
          }
        }
      }
    } catch (error) {
      console.error('Error in expiry reminders section:', error)
      results.errors.push('Failed to process expiry reminders')
    }

    // 2. Send upcoming leave notifications (for leaves starting in 2 days)
    try {
      const { data: upcomingLeaves, error: upcomingError } = await supabase
        .from('leave_requests')
        .select(`
          *,
          profiles!leave_requests_user_id_fkey(full_name, email, team_id)
        `)
        .eq('status', 'approved')
        .eq('start_date', twoDaysLater.toISOString().split('T')[0])

      if (upcomingError) {
        console.error('Error fetching upcoming leaves:', upcomingError)
        results.errors.push(`Failed to fetch upcoming leaves: ${upcomingError.message}`)
      } else if (upcomingLeaves && upcomingLeaves.length > 0) {
        for (const leave of upcomingLeaves) {
          try {
            // Get recipients: admins, accountants, and team leaders for this employee's team
            const { data: recipients, error: recipientsError } = await supabase
              .from('profiles')
              .select('email, role, team_id')
              .or(`role.eq.admin,role.eq.accountant,and(role.eq.team_leader,team_id.eq.${leave.profiles.team_id})`)

            if (recipientsError) {
              console.error('Error fetching notification recipients:', recipientsError)
              results.errors.push(`Failed to fetch recipients for ${leave.profiles.full_name}`)
              continue
            }

            if (recipients && recipients.length > 0) {
              const recipientEmails = recipients.map(r => r.email)

              await EmailService.sendUpcomingLeaveNotification(
                recipientEmails,
                {
                  full_name: leave.profiles.full_name,
                  email: leave.profiles.email
                },
                {
                  id: leave.id,
                  type: leave.type,
                  start_date: leave.start_date,
                  end_date: leave.end_date,
                  working_days: leave.working_days,
                  status: leave.status,
                  reason: leave.reason,
                  user: {
                    full_name: leave.profiles.full_name,
                    email: leave.profiles.email
                  }
                }
              )
              results.upcomingLeaveNotifications++
            }
          } catch (emailError) {
            console.error('Error sending upcoming leave notification:', emailError)
            results.errors.push(`Failed to send upcoming leave notification for ${leave.profiles.full_name}`)
          }
        }
      }
    } catch (error) {
      console.error('Error in upcoming leave notifications section:', error)
      results.errors.push('Failed to process upcoming leave notifications')
    }

    // Log the results
    console.log('📊 Email Reminder Results:', results)

    return NextResponse.json({
      success: true,
      message: 'Email reminders processed',
      results
    })
  } catch (error) {
    console.error('Error in send-reminders API:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}

// Allow GET for testing purposes
export async function GET() {
  return NextResponse.json({
    message: 'Email reminder endpoint is active. Use POST to trigger reminders.',
    timestamp: new Date().toISOString()
  })
}