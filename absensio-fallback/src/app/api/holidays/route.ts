import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/auth'

export async function GET() {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Only admins and accountants can access holidays list
    if (!['admin', 'accountant'].includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const supabase = await createClient()

    const { data: holidays, error } = await supabase
      .from('holidays')
      .select('*')
      .order('date', { ascending: false })

    if (error) {
      console.error('Error fetching holidays:', error)
      return NextResponse.json({ error: 'Failed to fetch holidays' }, { status: 500 })
    }

    return NextResponse.json(holidays || [])
  } catch (error) {
    console.error('Error in GET /api/holidays:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Only admins and accountants can add holidays
    if (!['admin', 'accountant'].includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json()
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('holidays')
      .insert({
        ...body,
        created_by: user.id,
      })
      .select()
      .single()

    if (error) {
      console.error('Error creating holiday:', error)
      return NextResponse.json({ error: 'Failed to create holiday' }, { status: 500 })
    }

    return NextResponse.json(data)
  } catch (error) {
    console.error('Error in POST /api/holidays:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}