import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import { sendEmail, emailTemplates } from '@/lib/email/resend'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user has permission (admin or team_leader)
    if (user.role !== 'admin' && user.role !== 'team_leader') {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
    }

    const body = await request.json()
    const { action, requestIds, rejectionReason } = body

    if (!action || !requestIds || !Array.isArray(requestIds) || requestIds.length === 0) {
      return NextResponse.json({ error: 'Invalid request data' }, { status: 400 })
    }

    const supabase = await createClient()

    // Validate that all requests exist and user has permission to manage them
    const { data: requests, error: fetchError } = await supabase
      .from('leave_requests')
      .select(`
        *,
        profiles!leave_requests_user_id_fkey(id, full_name, email, team_id)
      `)
      .in('id', requestIds)

    if (fetchError) {
      console.error('Error fetching requests:', fetchError)
      return NextResponse.json({ error: 'Failed to fetch requests' }, { status: 500 })
    }

    if (!requests || requests.length !== requestIds.length) {
      return NextResponse.json({ error: 'Some requests not found' }, { status: 404 })
    }

    // Check permissions for team leaders
    if (user.role === 'team_leader') {
      const userTeamId = user.team_id
      const unauthorizedRequests = requests.filter(r => r.profiles.team_id !== userTeamId)
      
      if (unauthorizedRequests.length > 0) {
        return NextResponse.json({ 
          error: 'You can only manage requests from your team' 
        }, { status: 403 })
      }
    }

    let updateData: any = {}
    let emailPromises: Promise<any>[] = []

    switch (action) {
      case 'approve':
        // Only approve pending requests
        const pendingApprovalRequests = requests.filter(r => r.status === 'pending')
        if (pendingApprovalRequests.length === 0) {
          return NextResponse.json({ 
            error: 'No pending requests to approve' 
          }, { status: 400 })
        }

        updateData = {
          status: 'approved',
          approver_id: user.id,
          approved_at: new Date().toISOString()
        }

        // Send approval emails
        emailPromises = pendingApprovalRequests.map(request => 
          sendEmail({
            to: request.profiles.email,
            subject: 'Your leave request has been approved',
            template: emailTemplates.leaveApproved({
              employeeName: request.profiles.full_name || request.profiles.email,
              startDate: request.start_date,
              endDate: request.end_date,
              leaveType: request.type,
              approverName: user.full_name || user.email
            })
          })
        )
        break

      case 'reject':
        if (!rejectionReason) {
          return NextResponse.json({ 
            error: 'Rejection reason is required' 
          }, { status: 400 })
        }

        // Only reject pending requests
        const pendingRejectionRequests = requests.filter(r => r.status === 'pending')
        if (pendingRejectionRequests.length === 0) {
          return NextResponse.json({ 
            error: 'No pending requests to reject' 
          }, { status: 400 })
        }

        updateData = {
          status: 'rejected',
          approver_id: user.id,
          rejection_reason: rejectionReason,
          approved_at: new Date().toISOString()
        }

        // Send rejection emails
        emailPromises = pendingRejectionRequests.map(request => 
          sendEmail({
            to: request.profiles.email,
            subject: 'Your leave request has been rejected',
            template: emailTemplates.leaveRejected({
              employeeName: request.profiles.full_name || request.profiles.email,
              startDate: request.start_date,
              endDate: request.end_date,
              leaveType: request.type,
              rejectionReason: rejectionReason,
              approverName: user.full_name || user.email
            })
          })
        )
        break

      case 'archive':
        // Archive (soft delete) approved or rejected requests
        const archivableRequests = requests.filter(r => 
          r.status === 'approved' || r.status === 'rejected'
        )
        
        if (archivableRequests.length === 0) {
          return NextResponse.json({ 
            error: 'Only approved or rejected requests can be archived' 
          }, { status: 400 })
        }

        // Add an archived flag to the metadata
        const { error: archiveError } = await supabase
          .from('leave_requests')
          .update({ 
            metadata: { 
              archived: true, 
              archived_at: new Date().toISOString(),
              archived_by: user.id 
            } 
          })
          .in('id', archivableRequests.map(r => r.id))

        if (archiveError) {
          console.error('Error archiving requests:', archiveError)
          return NextResponse.json({ error: 'Failed to archive requests' }, { status: 500 })
        }

        return NextResponse.json({ 
          success: true, 
          message: `Successfully archived ${archivableRequests.length} request(s)`,
          archived: archivableRequests.length
        })

      default:
        return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    }

    // For approve and reject actions, update the requests
    if (action === 'approve' || action === 'reject') {
      const targetRequests = requests.filter(r => r.status === 'pending')
      
      if (targetRequests.length > 0) {
        const { error: updateError } = await supabase
          .from('leave_requests')
          .update(updateData)
          .in('id', targetRequests.map(r => r.id))

        if (updateError) {
          console.error('Error updating requests:', updateError)
          return NextResponse.json({ error: 'Failed to update requests' }, { status: 500 })
        }

        // Update used leave days for approved paid leaves
        if (action === 'approve') {
          for (const request of targetRequests) {
            if (request.type === 'paid') {
              // Calculate working days
              const { data: holidaysData } = await supabase
                .from('holidays')
                .select('date')
                .gte('date', request.start_date)
                .lte('date', request.end_date)

              const holidays = holidaysData?.map(h => h.date) || []
              
              // Simple working days calculation (you may have a more complex function)
              const startDate = new Date(request.start_date)
              const endDate = new Date(request.end_date)
              let workingDays = 0
              
              for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                const dayOfWeek = d.getDay()
                const dateStr = d.toISOString().split('T')[0]
                
                if (dayOfWeek !== 0 && dayOfWeek !== 6 && !holidays.includes(dateStr)) {
                  workingDays++
                }
              }

              // Update user's used leave days
              const { error: profileError } = await supabase
                .from('profiles')
                .update({ 
                  used_leave_days: supabase.raw('used_leave_days + ?', [workingDays])
                })
                .eq('id', request.user_id)

              if (profileError) {
                console.error('Error updating used leave days:', profileError)
              }
            }
          }
        }

        // Send emails
        await Promise.allSettled(emailPromises)

        return NextResponse.json({ 
          success: true, 
          message: `Successfully ${action}ed ${targetRequests.length} request(s)`,
          processed: targetRequests.length
        })
      } else {
        return NextResponse.json({ 
          error: 'No pending requests to process' 
        }, { status: 400 })
      }
    }

    return NextResponse.json({ error: 'Unknown error' }, { status: 500 })

  } catch (error) {
    console.error('Error in bulk actions:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}