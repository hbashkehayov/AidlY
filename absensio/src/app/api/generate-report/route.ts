import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/auth-utils'
import { createClient } from '@/lib/supabase/server-typed'
import { generatePDFBlob } from '@/lib/pdf/generate-report'

export async function POST(request: NextRequest) {
  try {
    // Verify authentication
    const user = await getUser()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const { userId, startDate, endDate } = await request.json()
    
    // Check permissions
    if (user.role as any !== 'admin' && user.role as any !== 'manager' && userId !== user.id as any) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    const supabase = await createClient()

    // Fetch user profile
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()

    if (profileError || !profile) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Fetch attendance data
    const { data: attendance, error: attendanceError } = await supabase
      .from('attendance')
      .select('*')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true })

    if (attendanceError) {
      return NextResponse.json(
        { error: 'Failed to fetch attendance data' },
        { status: 500 }
      )
    }

    // Process attendance data
    const attendanceData = attendance?.map(record => {
      const checkIn = record.check_in ? new Date(record.check_in).toLocaleTimeString() : '-'
      const checkOut = record.check_out ? new Date(record.check_out).toLocaleTimeString() : '-'
      
      let hours = '-'
      if (record.check_in && record.check_out) {
        const diff = new Date(record.check_out).getTime() - new Date(record.check_in).getTime()
        const hoursWorked = Math.floor(diff / (1000 * 60 * 60))
        const minutesWorked = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
        hours = `${hoursWorked}h ${minutesWorked}m`
      }

      return {
        date: new Date(record.date).toLocaleDateString(),
        checkIn,
        checkOut,
        status: record.status,
        hours
      }
    }) || []

    // Calculate summary
    const summary = {
      totalDays: attendanceData.length,
      presentDays: attendanceData.filter(d => d.status === 'present').length,
      absentDays: attendanceData.filter(d => d.status === 'absent').length,
      lateDays: attendanceData.filter(d => d.status === 'late').length,
      leaveDays: attendanceData.filter(d => d.status === 'leave').length,
      totalHours: '0h', // Calculate from actual data
      averageHours: '0h', // Calculate from actual data
    }

    // Prepare report data
    const reportData = {
      employeeName: profile.full_name as any || profile.email as any,
      employeeId: profile.id as any,
      department: profile.department || 'N/A',
      period: `${new Date(startDate).toLocaleDateString()} - ${new Date(endDate).toLocaleDateString()}`,
      attendanceData,
      summary
    }

    // Generate PDF
    const pdfBlob = await generatePDFBlob(reportData)
    
    // Convert blob to base64 for transmission
    const buffer = await pdfBlob.arrayBuffer()
    const base64 = Buffer.from(buffer).toString('base64')

    return NextResponse.json({
      success: true,
      pdf: base64,
      reportData
    })

  } catch (error) {
    console.error('Error generating report:', error)
    return NextResponse.json(
      { error: 'Failed to generate report' },
      { status: 500 }
    )
  }
}