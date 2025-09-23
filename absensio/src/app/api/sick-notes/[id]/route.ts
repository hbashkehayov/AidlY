import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get sick note with user profile
    const { data: sickNote, error } = await supabase
      .from('sick_notes')
      .select(`
        *,
        profiles!sick_notes_user_id_fkey(full_name, email, team_id)
      `)
      .eq('id', id)
      .single()

    if (error || !sickNote) {
      return NextResponse.json({ error: 'Sick note not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canView = 
      sickNote.user_id === user.id || // Own sick note
      userProfile?.role === 'admin' || // Admin can view all
      userProfile?.role === 'accountant' || // Accountant can view all
      (userProfile?.role === 'team_leader' && userProfile.team_id === sickNote.profiles?.team_id) // Team leader can view team's

    if (!canView) {
      return NextResponse.json(
        { error: 'Insufficient permissions to view this sick note' },
        { status: 403 }
      )
    }

    return NextResponse.json({ data: sickNote })
  } catch (error) {
    console.error('Error fetching sick note:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get existing sick note
    const { data: existingSickNote, error: fetchError } = await supabase
      .from('sick_notes')
      .select(`
        *,
        profiles!sick_notes_user_id_fkey(team_id)
      `)
      .eq('id', id)
      .single()

    if (fetchError || !existingSickNote) {
      return NextResponse.json({ error: 'Sick note not found' }, { status: 404 })
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canEdit = 
      existingSickNote.user_id === user.id || // Own sick note
      userProfile?.role === 'admin' || // Admin can edit all
      (userProfile?.role === 'team_leader' && userProfile.team_id === existingSickNote.profiles?.team_id) // Team leader can edit team's

    if (!canEdit) {
      return NextResponse.json(
        { error: 'Insufficient permissions to edit this sick note' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { file_url, start_date, end_date } = body

    // Validate date logic if dates are being updated
    if (start_date && end_date) {
      const startDate = new Date(start_date)
      const endDate = new Date(end_date)
      
      if (startDate > endDate) {
        return NextResponse.json(
          { error: 'End date must be after or equal to start date' },
          { status: 400 }
        )
      }

      // Check for overlapping sick notes (excluding current one)
      const { data: overlapping } = await supabase
        .from('sick_notes')
        .select('id')
        .eq('user_id', existingSickNote.user_id)
        .neq('id', params.id as any)
        .lte('start_date', end_date)
        .gte('end_date', start_date)

      if (overlapping && overlapping.length > 0) {
        return NextResponse.json(
          { error: 'Overlapping sick note period found. Please check existing records.' },
          { status: 400 }
        )
      }
    }

    // Validate file URL if being updated
    if (file_url && !file_url.includes('supabase')) {
      return NextResponse.json(
        { error: 'Invalid file URL. File must be uploaded to Supabase storage.' },
        { status: 400 }
      )
    }

    // Update sick note
    const updateData: any = {}
    if (file_url !== undefined) updateData.file_url = file_url
    if (start_date !== undefined) updateData.start_date = start_date
    if (end_date !== undefined) updateData.end_date = end_date

    const { data, error } = await supabase
      .from('sick_notes')
      .update(updateData)
      .eq('id', id)
      .select(`
        *,
        profiles!sick_notes_user_id_fkey(full_name, email)
      `)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ 
      data,
      message: 'Sick note updated successfully' 
    })
  } catch (error) {
    console.error('Error updating sick note:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get existing sick note
    const { data: existingSickNote, error: fetchError } = await supabase
      .from('sick_notes')
      .select(`
        *,
        profiles!sick_notes_user_id_fkey(team_id, full_name, email)
      `)
      .eq('id', id)
      .single()

    if (fetchError || !existingSickNote) {
      return NextResponse.json({ error: 'Sick note not found' }, { status: 404 })
    }

    // Check permissions - Only admins and accountants can archive
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canArchive = 
      userProfile?.role === 'admin' || // Only admin can archive
      userProfile?.role === 'accountant' // Only accountant can archive

    if (!canArchive) {
      return NextResponse.json(
        { error: 'Only administrators and accountants can archive sick notes' },
        { status: 403 }
      )
    }

    // Archive the sick note by updating metadata instead of deleting
    const currentMetadata = existingSickNote.metadata || {}
    const updatedMetadata = {
      ...currentMetadata,
      archived: 'true',
      archived_at: new Date().toISOString(),
      archived_by: user.id
    }

    const { error: archiveError } = await supabase
      .from('sick_notes')
      .update({
        metadata: updatedMetadata
      })
      .eq('id', id)

    if (archiveError) {
      return NextResponse.json({ error: archiveError.message }, { status: 500 })
    }

    return NextResponse.json({ 
      message: 'Sick note archived successfully' 
    })
  } catch (error) {
    console.error('Error archiving sick note:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}