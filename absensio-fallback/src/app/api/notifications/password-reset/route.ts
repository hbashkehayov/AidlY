import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

export async function POST(request: NextRequest) {
  try {
    const { email, full_name, reset_by } = await request.json()

    if (!email || !full_name) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const emailContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Password Reset Notification</h2>

        <p>Hi ${full_name},</p>

        <p>Your password has been reset by ${reset_by || 'an administrator'} in the Absensio Leave Management System.</p>

        <p>Please contact your administrator for your new password details.</p>

        <div style="background: #f5f5f5; padding: 15px; border-radius: 5px; margin: 20px 0;">
          <p style="margin: 0;"><strong>Important:</strong> For security reasons, please change your password after your first login.</p>
        </div>

        <p>If you have any questions, please contact your system administrator.</p>

        <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
        <p style="color: #888; font-size: 12px;">
          This is an automated notification from Absensio Leave Management System.
        </p>
      </div>
    `

    const { data, error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || 'noreply@absensio.com',
      to: [email],
      subject: 'Password Reset Notification - Absensio',
      html: emailContent,
    })

    if (error) {
      console.error('Error sending password reset notification:', error)
      return NextResponse.json({ error: 'Failed to send email' }, { status: 500 })
    }

    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error('Error in POST /api/notifications/password-reset:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}