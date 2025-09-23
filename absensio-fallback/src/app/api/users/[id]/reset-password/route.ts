import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/auth'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const currentUser = await getCurrentUser()

    if (!currentUser || currentUser.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { password, send_email } = await request.json()

    if (!password) {
      return NextResponse.json({ error: 'Password is required' }, { status: 400 })
    }

    const supabase = await createClient()

    // Get user email for the reset
    const { data: user, error: userError } = await supabase
      .from('profiles')
      .select('email, full_name')
      .eq('id', id)
      .single()

    if (userError || !user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Update user password
    const { error: updateError } = await supabase.auth.admin.updateUserById(id, {
      password: password
    })

    if (updateError) {
      console.error('Error updating password:', updateError)
      return NextResponse.json({ error: 'Failed to reset password' }, { status: 500 })
    }

    // Optionally send email notification
    if (send_email) {
      try {
        const emailResponse = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL}/api/notifications/password-reset`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: user.email,
            full_name: user.full_name,
            reset_by: currentUser.full_name
          })
        })

        if (!emailResponse.ok) {
          console.warn('Failed to send password reset notification email')
        }
      } catch (emailError) {
        console.warn('Error sending password reset notification:', emailError)
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Password reset successfully'
    })
  } catch (error) {
    console.error('Error in POST /api/users/[id]/reset-password:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}