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
        { error: 'You do not have permission to view this sick note' },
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
      
      // If the file doesn't exist in storage, try to create a simple PDF with the information
      if (downloadError.message.includes('not found')) {
        // Generate a simple PDF with sick note information
        const pdfContent = await generateSickNotePDF(sickNote)
        
        return new NextResponse(pdfContent, {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `inline; filename="sick-note-${sickNote.start_date}-${sickNote.end_date}.pdf"`,
            'Cache-Control': 'no-store'
          }
        })
      }
      
      return NextResponse.json(
        { error: 'Failed to retrieve file: ' + downloadError.message },
        { status: 500 }
      )
    }

    // Convert Blob to ArrayBuffer then to Buffer
    const arrayBuffer = await fileData.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // Determine content type based on file extension
    const extension = fileName.split('.').pop()?.toLowerCase()
    let contentType = 'application/octet-stream'
    
    if (extension === 'pdf') {
      contentType = 'application/pdf'
    } else if (extension === 'jpg' || extension === 'jpeg') {
      contentType = 'image/jpeg'
    } else if (extension === 'png') {
      contentType = 'image/png'
    }

    // Return the file with appropriate headers
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="sick-note-${sickNote.start_date}-${sickNote.end_date}.${extension}"`,
        'Cache-Control': 'no-store'
      }
    })

  } catch (error) {
    console.error('Error viewing sick note:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// Fallback function to generate a simple PDF if the original file is not found
async function generateSickNotePDF(sickNote: any): Promise<Buffer> {
  const { Document, Page, Text, View, StyleSheet, pdf } = await import('@react-pdf/renderer')
  const React = await import('react')
  
  const styles = StyleSheet.create({
    page: {
      padding: 40,
      fontFamily: 'Helvetica'
    },
    title: {
      fontSize: 24,
      marginBottom: 20,
      textAlign: 'center'
    },
    section: {
      marginBottom: 15
    },
    label: {
      fontSize: 12,
      fontWeight: 'bold',
      marginBottom: 5
    },
    value: {
      fontSize: 11,
      marginBottom: 10
    },
    footer: {
      position: 'absolute',
      bottom: 40,
      left: 40,
      right: 40,
      textAlign: 'center',
      fontSize: 10,
      color: '#666'
    }
  })

  const SickNoteDocument = () => (
    React.createElement(Document, {},
      React.createElement(Page, { style: styles.page },
        React.createElement(View, {},
          React.createElement(Text, { style: styles.title }, 'Sick Note Record'),
          React.createElement(View, { style: styles.section },
            React.createElement(Text, { style: styles.label }, 'Employee:'),
            React.createElement(Text, { style: styles.value }, 
              sickNote.profiles?.full_name || sickNote.profiles?.email || 'Unknown')
          ),
          React.createElement(View, { style: styles.section },
            React.createElement(Text, { style: styles.label }, 'Period:'),
            React.createElement(Text, { style: styles.value }, 
              `From: ${new Date(sickNote.start_date).toLocaleDateString()}`),
            React.createElement(Text, { style: styles.value }, 
              `To: ${new Date(sickNote.end_date).toLocaleDateString()}`)
          ),
          React.createElement(View, { style: styles.section },
            React.createElement(Text, { style: styles.label }, 'Uploaded On:'),
            React.createElement(Text, { style: styles.value }, 
              new Date(sickNote.created_at).toLocaleString())
          ),
          React.createElement(Text, { style: styles.footer }, 
            'This is a system-generated document. Original file may not be available.')
        )
      )
    )
  )

  const pdfDoc = pdf(React.createElement(SickNoteDocument))
  const pdfBuffer = await pdfDoc.toBuffer()
  return pdfBuffer
}