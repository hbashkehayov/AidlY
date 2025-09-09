import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    
    // Check if user is admin
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (userProfile?.role !== 'admin') {
      return NextResponse.json(
        { error: 'Only admins can sync sick notes to leave requests' },
        { status: 403 }
      )
    }

    // Get all sick notes that don't have corresponding leave requests
    const { data: sickNotes, error: sickNotesError } = await supabase
      .from('sick_notes')
      .select('*')
      .order('created_at', { ascending: true })

    if (sickNotesError) {
      return NextResponse.json({ error: sickNotesError.message }, { status: 500 })
    }

    if (!sickNotes || sickNotes.length === 0) {
      return NextResponse.json({ 
        message: 'No sick notes found',
        synced: 0,
        errors: 0 
      })
    }

    let synced = 0
    let errors = 0
    const syncErrors: string[] = []

    for (const sickNote of sickNotes) {
      try {
        // Check if a leave request already exists for this sick note period
        const { data: existingRequest } = await supabase
          .from('leave_requests')
          .select('id')
          .eq('user_id', sickNote.user_id)
          .eq('type', 'sick')
          .eq('status', 'approved')
          .lte('start_date', sickNote.end_date)
          .gte('end_date', sickNote.start_date)
          .single()

        if (existingRequest) {
          // Leave request already exists for this period, skip
          continue
        }

        // Create an approved sick leave request
        const { error: leaveError } = await supabase
          .from('leave_requests')
          .insert({
            user_id: sickNote.user_id,
            type: 'sick',
            start_date: sickNote.start_date,
            end_date: sickNote.end_date,
            status: 'approved',
            approver_id: user.id, // Admin doing the sync
            approved_at: sickNote.created_at, // Use sick note creation time
            note: `Auto-synced from sick note. File: ${sickNote.file_url}`
          })

        if (leaveError) {
          errors++
          syncErrors.push(`Sick note ${sickNote.id}: ${leaveError.message}`)
          continue
        }

        synced++
      } catch (error) {
        errors++
        syncErrors.push(`Sick note ${sickNote.id}: ${(error as Error).message}`)
      }
    }

    return NextResponse.json({
      message: `Sync completed. ${synced} sick notes converted to leave requests.`,
      synced,
      errors,
      errorDetails: syncErrors
    })

  } catch (error) {
    console.error('Error syncing sick notes:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}