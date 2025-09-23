import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const ALLOWED_FILE_TYPES = ['image/png', 'image/jpeg', 'application/pdf', 'text/csv']
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const formData = await request.formData()
    const files = formData.getAll('files') as File[]
    const leaveType = formData.get('leaveType') as string

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files provided' }, { status: 400 })
    }

    if (!['sick', 'maternity', 'paternity'].includes(leaveType)) {
      return NextResponse.json({ error: 'Invalid leave type for file upload' }, { status: 400 })
    }

    // Validate files
    for (const file of files) {
      if (!ALLOWED_FILE_TYPES.includes(file.type)) {
        return NextResponse.json(
          { error: `File type ${file.type} is not allowed. Please upload PNG, JPEG, PDF, or CSV files only.` },
          { status: 400 }
        )
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: `File ${file.name} is too large. Maximum size is 5MB.` },
          { status: 400 }
        )
      }
    }

    const uploadedFiles = []

    // Note: Bucket should be created via migration, not programmatically

    // Upload files to Supabase Storage
    for (const file of files) {
      const fileExt = file.name.split('.').pop()
      const fileName = `${user.id}/${leaveType}/${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`

      // Convert file to ArrayBuffer for upload
      const arrayBuffer = await file.arrayBuffer()

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('leave-documents')
        .upload(fileName, arrayBuffer, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type,
        })

      if (uploadError) {
        console.error('File upload error:', uploadError)
        console.error('Upload details:', { fileName, fileSize: file.size, fileType: file.type })
        return NextResponse.json(
          { error: `Failed to upload file ${file.name}: ${uploadError.message}` },
          { status: 500 }
        )
      }

      // Get the public URL
      const { data: urlData } = supabase.storage
        .from('leave-documents')
        .getPublicUrl(fileName)

      // Store document record in database (without leave_request_id initially)
      const { data: docData, error: docError } = await supabase
        .from('leave_documents')
        .insert({
          user_id: user.id,
          file_url: urlData.publicUrl,
          original_filename: file.name,
          file_size: file.size,
          mime_type: file.type,
          leave_type: leaveType,
          leave_request_id: null, // Will be updated when leave request is created
          metadata: {
            upload_timestamp: new Date().toISOString(),
            storage_path: fileName,
          }
        })
        .select()
        .single()

      if (docError) {
        console.error('Database insert error:', docError)
        console.error('Error details:', {
          message: docError.message,
          details: docError.details,
          hint: docError.hint,
          code: docError.code
        })
        // Try to clean up the uploaded file
        await supabase.storage.from('leave-documents').remove([fileName])
        return NextResponse.json(
          { error: `Failed to save document record for ${file.name}: ${docError.message}` },
          { status: 500 }
        )
      }

      uploadedFiles.push({
        id: docData.id,
        originalName: file.name,
        fileName: fileName,
        url: urlData.publicUrl,
        size: file.size,
        type: file.type,
        uploadedAt: docData.created_at,
      })
    }

    return NextResponse.json({
      message: 'Files uploaded successfully',
      files: uploadedFiles,
    })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const fileName = searchParams.get('fileName')

    if (!fileName) {
      return NextResponse.json({ error: 'File name is required' }, { status: 400 })
    }

    // Verify the file belongs to the authenticated user
    if (!fileName.startsWith(user.id)) {
      return NextResponse.json({ error: 'Unauthorized to delete this file' }, { status: 403 })
    }

    const { error: deleteError } = await supabase.storage
      .from('leave-documents')
      .remove([fileName])

    if (deleteError) {
      console.error('File deletion error:', deleteError)
      return NextResponse.json(
        { error: 'Failed to delete file' },
        { status: 500 }
      )
    }

    return NextResponse.json({ message: 'File deleted successfully' })
  } catch (error) {
    console.error('Delete error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}