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
        { error: 'Only admins can reset archived status' },
        { status: 403 }
      )
    }

    // First, get count of currently archived sick notes
    const { data: archivedNotes, error: countError } = await supabase
      .from('sick_notes')
      .select('id')
      .eq('metadata->archived', 'true')

    if (countError) {
      return NextResponse.json({ error: countError.message }, { status: 500 })
    }

    const archivedCount = archivedNotes?.length || 0

    // Reset all sick notes to have empty metadata (unarchived)
    const { error: resetError } = await supabase
      .from('sick_notes')
      .update({ metadata: {} })
      .eq('metadata->archived', 'true')

    if (resetError) {
      return NextResponse.json({ error: resetError.message }, { status: 500 })
    }

    return NextResponse.json({
      message: `Successfully reset ${archivedCount} sick notes from archived to normal status`,
      resettedCount: archivedCount
    })

  } catch (error) {
    console.error('Error resetting archived sick notes:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}