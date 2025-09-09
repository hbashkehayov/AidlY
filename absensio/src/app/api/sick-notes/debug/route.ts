import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET(request: NextRequest) {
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
        { error: 'Only admins can access debug information' },
        { status: 403 }
      )
    }

    // Get all sick notes with their metadata
    const { data: allSickNotes, error } = await supabase
      .from('sick_notes')
      .select('id, user_id, start_date, end_date, created_at, metadata')
      .order('created_at', { ascending: false })
      .limit(20)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Analyze the data
    const analysis = {
      total: allSickNotes?.length || 0,
      withEmptyMetadata: allSickNotes?.filter(note => !note.metadata || Object.keys(note.metadata).length === 0).length || 0,
      withArchivedTrue: allSickNotes?.filter(note => note.metadata?.archived === 'true').length || 0,
      withArchivedFalse: allSickNotes?.filter(note => note.metadata?.archived === 'false').length || 0,
      withOtherMetadata: allSickNotes?.filter(note => 
        note.metadata && 
        Object.keys(note.metadata).length > 0 && 
        note.metadata.archived !== 'true' && 
        note.metadata.archived !== 'false'
      ).length || 0,
      samples: allSickNotes?.slice(0, 5).map(note => ({
        id: note.id,
        created_at: note.created_at,
        metadata: note.metadata,
        archived_status: note.metadata?.archived || 'undefined'
      }))
    }

    return NextResponse.json({ 
      message: 'Debug information for sick notes',
      analysis,
      allNotes: allSickNotes
    })

  } catch (error) {
    console.error('Error in debug endpoint:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}