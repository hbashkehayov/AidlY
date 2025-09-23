import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const lastSickNotesVisit = searchParams.get('last_sick_notes_visit')

    const supabase = await createClient()
    
    // Get user's profile and role
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const counts: {
      pendingRequests?: number
      teamPendingRequests?: number
      newSickNotes?: number
      myPendingRequests?: number
    } = {}

    // For all users - count their own pending requests
    const { count: myPendingCount } = await supabase
      .from('leave_requests')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('status', 'pending')

    counts.myPendingRequests = myPendingCount || 0

    // For team leaders - count pending requests from their team
    if (profile.role === 'team_leader' && profile.team_id) {
      // Get team members
      const { data: teamMembers } = await supabase
        .from('profiles')
        .select('id')
        .eq('team_id', profile.team_id)
        .neq('id', user.id) // Exclude self

      if (teamMembers && teamMembers.length > 0) {
        const memberIds = teamMembers.map(m => m.id)
        
        const { count: teamPendingCount } = await supabase
          .from('leave_requests')
          .select('*', { count: 'exact', head: true })
          .in('user_id', memberIds)
          .eq('status', 'pending')

        counts.teamPendingRequests = teamPendingCount || 0
      } else {
        counts.teamPendingRequests = 0
      }

      // Count new sick notes from team members (created since last visit or 7 days ago)
      const cutoffDate = lastSickNotesVisit 
        ? new Date(lastSickNotesVisit)
        : (() => {
            const sevenDaysAgo = new Date()
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
            return sevenDaysAgo
          })()

      if (teamMembers && teamMembers.length > 0) {
        const memberIds = teamMembers.map(m => m.id)
        
        const { count: sickNotesCount } = await supabase
          .from('sick_notes')
          .select('*', { count: 'exact', head: true })
          .in('user_id', memberIds)
          .gte('created_at', cutoffDate.toISOString())
          .not('metadata->archived', 'eq', 'true')

        counts.newSickNotes = sickNotesCount || 0
      } else {
        counts.newSickNotes = 0
      }
    }

    // For admins - count all pending requests
    if (profile.role === 'admin') {
      const { count: allPendingCount } = await supabase
        .from('leave_requests')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending')

      counts.pendingRequests = allPendingCount || 0
      counts.teamPendingRequests = allPendingCount || 0

      // Count all new sick notes (created since last visit or 7 days ago, excluding archived)
      const cutoffDate = lastSickNotesVisit 
        ? new Date(lastSickNotesVisit)
        : (() => {
            const sevenDaysAgo = new Date()
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
            return sevenDaysAgo
          })()

      const { count: sickNotesCount } = await supabase
        .from('sick_notes')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', cutoffDate.toISOString())
        .not('metadata->archived', 'eq', 'true')

      counts.newSickNotes = sickNotesCount || 0
    }

    // For accountants - count new sick notes (excluding archived, since last visit)
    if (profile.role === 'accountant') {
      const cutoffDate = lastSickNotesVisit 
        ? new Date(lastSickNotesVisit)
        : (() => {
            const sevenDaysAgo = new Date()
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
            return sevenDaysAgo
          })()

      const { count: sickNotesCount } = await supabase
        .from('sick_notes')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', cutoffDate.toISOString())
        .not('metadata->archived', 'eq', 'true')

      counts.newSickNotes = sickNotesCount || 0
    }

    return NextResponse.json({ counts })
  } catch (error) {
    console.error('Error fetching notification counts:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}