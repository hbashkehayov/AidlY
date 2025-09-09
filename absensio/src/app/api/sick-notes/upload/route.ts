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

    const supabase = await createClient()

    // Get form data
    const formData = await request.formData()
    const file = formData.get('file') as File
    const userId = formData.get('user_id') as string
    const startDate = formData.get('start_date') as string
    const endDate = formData.get('end_date') as string

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      )
    }

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'Start date and end date are required' },
        { status: 400 }
      )
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file type. Only JPG, PNG, and PDF files are allowed.' },
        { status: 400 }
      )
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024 // 10MB
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: 'File size too large. Maximum 10MB allowed.' },
        { status: 400 }
      )
    }

    // Determine target user
    const targetUserId = userId || user.id

    // Check permissions for uploading for other users
    if (userId && userId !== user.id) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', user.id)
        .single()

      if (userProfile?.role === 'employee') {
        return NextResponse.json(
          { error: 'Employees can only upload their own sick notes' },
          { status: 403 }
        )
      }

      if (userProfile?.role === 'team_leader') {
        // Check if target user is in the same team
        const { data: targetProfile } = await supabase
          .from('profiles')
          .select('team_id')
          .eq('id', userId)
          .single()

        if (targetProfile?.team_id !== userProfile.team_id) {
          return NextResponse.json(
            { error: 'Team leaders can only upload sick notes for their team members' },
            { status: 403 }
          )
        }
      }
      // Admins can upload for anyone
    }

    // Validate dates
    const start = new Date(startDate)
    const end = new Date(endDate)
    
    if (start > end) {
      return NextResponse.json(
        { error: 'End date must be after or equal to start date' },
        { status: 400 }
      )
    }

    // Generate unique file name
    const fileExtension = file.name.split('.').pop()
    const fileName = `${targetUserId}_${Date.now()}.${fileExtension}`

    try {
      // Convert File to ArrayBuffer
      const fileBuffer = await file.arrayBuffer()
      const fileBytes = new Uint8Array(fileBuffer)

      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('sick-notes')
        .upload(fileName, fileBytes, {
          contentType: file.type,
          upsert: false
        })

      if (uploadError) {
        console.error('Upload error:', uploadError)
        return NextResponse.json(
          { error: 'Failed to upload file: ' + uploadError.message },
          { status: 500 }
        )
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('sick-notes')
        .getPublicUrl(fileName)

      const fileUrl = urlData.publicUrl

      // Check for overlapping sick notes
      const { data: overlappingSickNotes } = await supabase
        .from('sick_notes')
        .select('id')
        .eq('user_id', targetUserId)
        .lte('start_date', endDate)
        .gte('end_date', startDate)

      if (overlappingSickNotes && overlappingSickNotes.length > 0) {
        // Clean up uploaded file
        await supabase.storage.from('sick-notes').remove([fileName])
        
        return NextResponse.json(
          { error: 'Overlapping sick note period found. Please check existing records.' },
          { status: 400 }
        )
      }

      // Check for overlapping approved sick leave requests
      const { data: overlappingLeaves } = await supabase
        .from('leave_requests')
        .select('id')
        .eq('user_id', targetUserId)
        .eq('type', 'sick')
        .eq('status', 'approved')
        .lte('start_date', endDate)
        .gte('end_date', startDate)

      if (overlappingLeaves && overlappingLeaves.length > 0) {
        // Clean up uploaded file
        await supabase.storage.from('sick-notes').remove([fileName])
        
        return NextResponse.json(
          { error: 'Overlapping sick leave request already exists for this period.' },
          { status: 400 }
        )
      }

      // Create sick note record
      console.log('Creating sick note record for user:', targetUserId)
      const { data: sickNote, error: dbError } = await supabase
        .from('sick_notes')
        .insert({
          user_id: targetUserId,
          file_url: fileUrl,
          start_date: startDate,
          end_date: endDate,
          metadata: {} // Explicitly set empty metadata to ensure not archived
        })
        .select(`
          *,
          profiles!sick_notes_user_id_fkey(full_name, email)
        `)
        .single()

      if (dbError) {
        // Clean up uploaded file if database insert fails
        await supabase.storage.from('sick-notes').remove([fileName])
        
        return NextResponse.json(
          { error: 'Failed to create sick note record: ' + dbError.message },
          { status: 500 }
        )
      }

      console.log('Sick note created successfully:', {
        id: sickNote.id,
        metadata: sickNote.metadata,
        archived: sickNote.metadata?.archived
      })

      // Automatically create an approved sick leave request
      try {
        const { error: leaveError } = await supabase
          .from('leave_requests')
          .insert({
            user_id: targetUserId,
            type: 'sick',
            start_date: startDate,
            end_date: endDate,
            status: 'approved',
            approver_id: user.id, // Person who uploaded the sick note is the approver
            approved_at: new Date().toISOString(),
            note: `Sick note uploaded by ${user.email}. Reference: ${fileName}`
          })
          .select()
          .single()

        if (leaveError) {
          console.error('Error creating leave request for sick note:', leaveError)
          // Don't fail the entire operation, but log the error
        }
      } catch (leaveRequestError) {
        console.error('Error creating leave request:', leaveRequestError)
        // Don't fail the entire operation
      }

      // Send notification to accountants
      try {
        const { data: accountants } = await supabase
          .from('profiles')
          .select('email, full_name')
          .eq('role', 'accountant')

        if (accountants && accountants.length > 0) {
          for (const accountant of accountants) {
            const emailData = emailTemplates.sickNoteUploaded({
              accountantName: (accountant as any).full_name || 'Accountant',
              employeeName: (sickNote.profiles as any)?.full_name || (sickNote.profiles as any)?.email || 'Employee',
              startDate: sickNote.start_date,
              endDate: sickNote.end_date,
              fileUrl: sickNote.file_url
            })

            await sendEmail({
              to: (accountant as any).email,
              ...emailData
            })
          }
        }
      } catch (emailError) {
        // Log email error but don't fail the upload
        console.error('Error sending sick note notification emails:', emailError)
      }

      return NextResponse.json({ 
        data: sickNote,
        message: 'Sick note uploaded successfully'
      }, { status: 201 })

    } catch (uploadError) {
      console.error('File upload error:', uploadError)
      return NextResponse.json(
        { error: 'Failed to process file upload' },
        { status: 500 }
      )
    }

  } catch (error) {
    console.error('Error uploading sick note:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}