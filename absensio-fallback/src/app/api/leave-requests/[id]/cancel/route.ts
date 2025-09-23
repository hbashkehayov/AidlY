import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get the leave request to check ownership and status
    const { data: leaveRequest, error: fetchError } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('id', id)
      .single()

    if (fetchError || !leaveRequest) {
      return NextResponse.json({ error: 'Leave request not found' }, { status: 404 })
    }

    // Check authorization - users can only delete their own PENDING requests
    const isOwner = leaveRequest.user_id === user.id

    if (!isOwner) {
      return NextResponse.json({ error: 'You can only cancel your own leave requests' }, { status: 403 })
    }

    // Check if request can be cancelled - ONLY allow pending requests
    if (leaveRequest.status !== 'pending') {
      return NextResponse.json(
        { error: `Cannot cancel a ${leaveRequest.status} request. Only pending requests can be cancelled.` },
        { status: 400 }
      )
    }

    // Simply delete the pending request
    const { error: deleteError } = await supabase
      .from('leave_requests')
      .delete()
      .eq('id', id)

    if (deleteError) {
      console.error('Delete error:', deleteError)
      return NextResponse.json({ error: 'Failed to cancel leave request' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: 'Leave request cancelled successfully'
    })
  } catch (error) {
    console.error('Error cancelling leave request:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}