import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // Get the sick note record
    const { data: sickNote, error: fetchError } = await supabase
      .from('sick_notes')
      .select(`
        *,
        profiles!sick_notes_user_id_fkey(full_name, email, team_id)
      `)
      .eq('id', params.id)
      .single()

    if (fetchError || !sickNote) {
      return NextResponse.json(
        { error: 'Sick note not found' },
        { status: 404 }
      )
    }

    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role, team_id')
      .eq('id', user.id)
      .single()

    const canView = 
      userProfile?.role === 'admin' ||
      userProfile?.role === 'accountant' ||
      sickNote.user_id === user.id ||
      (userProfile?.role === 'team_leader' && sickNote.profiles?.team_id === userProfile.team_id)

    if (!canView) {
      return NextResponse.json(
        { error: 'You do not have permission to download this sick note' },
        { status: 403 }
      )
    }

    // Extract the file name from the URL
    const urlParts = sickNote.file_url.split('/')
    const fileName = urlParts[urlParts.length - 1]

    // Download the file from Supabase Storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('sick-notes')
      .download(fileName)

    if (downloadError) {
      console.error('Download error:', downloadError)
      return NextResponse.json(
        { error: 'Failed to retrieve file: ' + downloadError.message },
        { status: 500 }
      )
    }

    // Convert Blob to ArrayBuffer then to Buffer
    const arrayBuffer = await fileData.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // Determine content type and file extension
    const extension = fileName.split('.').pop()?.toLowerCase()
    let contentType = 'application/octet-stream'
    
    if (extension === 'pdf') {
      contentType = 'application/pdf'
    } else if (extension === 'jpg' || extension === 'jpeg') {
      contentType = 'image/jpeg'
    } else if (extension === 'png') {
      contentType = 'image/png'
    }

    // Generate a meaningful filename
    const employeeName = sickNote.profiles?.full_name || 'employee'
    const cleanEmployeeName = employeeName.replace(/[^a-zA-Z0-9]/g, '_')
    const downloadFileName = `sick-note-${cleanEmployeeName}-${sickNote.start_date}-${sickNote.end_date}.${extension}`

    // Return the file with download headers
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${downloadFileName}"`,
        'Cache-Control': 'no-store'
      }
    })

  } catch (error) {
    console.error('Error downloading sick note:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}