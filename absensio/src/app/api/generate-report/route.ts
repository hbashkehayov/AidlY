import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/auth-utils'
import { createClient } from '@/lib/supabase/server-typed'
import { generatePDFBlob } from '@/lib/pdf/generate-report'
import ExcelJS from 'exceljs'
import { formatBulgarianDate } from '@/lib/utils/working-days'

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

    const { userId, startDate, endDate, format = 'pdf' } = await request.json()
    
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

    if (format === 'excel') {
      // Generate Excel report
      const workbook = new ExcelJS.Workbook()
      workbook.creator = 'Absensio Leave Management System'
      workbook.created = new Date()

      const worksheet = workbook.addWorksheet('Посещаемост', {
        headerFooter: { firstHeader: 'Absensio - Справка за посещаемост' }
      })

      // Title
      worksheet.mergeCells('A1:F2')
      const titleCell = worksheet.getCell('A1')
      titleCell.value = `Справка за посещаемост - ${reportData.employeeName}`
      titleCell.font = { bold: true, size: 16, color: { argb: '366092' } }
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' }

      // Period
      worksheet.getCell('A3').value = `Период: ${reportData.period}`
      worksheet.getCell('A3').font = { bold: true, size: 12 }

      // Headers
      worksheet.getRow(5).values = [
        'Дата',
        'Влизане',
        'Излизане',
        'Статус',
        'Работни часове'
      ]

      const headerRow = worksheet.getRow(5)
      headerRow.font = { bold: true, color: { argb: 'FFFFFF' } }
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: '366092' }
      }

      worksheet.columns = [
        { key: 'date', width: 15 },
        { key: 'checkIn', width: 12 },
        { key: 'checkOut', width: 12 },
        { key: 'status', width: 15 },
        { key: 'hours', width: 15 }
      ]

      const statusMapping: Record<string, string> = {
        'present': 'Присъстващ',
        'absent': 'Отсъстващ',
        'late': 'Закъснение',
        'leave': 'В отпуск'
      }

      attendanceData.forEach(record => {
        worksheet.addRow({
          date: record.date,
          checkIn: record.checkIn,
          checkOut: record.checkOut,
          status: statusMapping[record.status] || record.status,
          hours: record.hours
        })
      })

      // Summary section
      const summaryStartRow = attendanceData.length + 7
      worksheet.getCell(`A${summaryStartRow}`).value = 'ОБОБЩЕНИЕ'
      worksheet.getCell(`A${summaryStartRow}`).font = { bold: true, size: 14, color: { argb: '366092' } }
      worksheet.mergeCells(`A${summaryStartRow}:D${summaryStartRow}`)

      const summaryData = [
        ['Общо дни:', summary.totalDays],
        ['Присъстващи дни:', summary.presentDays],
        ['Отсъстващи дни:', summary.absentDays],
        ['Дни със закъснение:', summary.lateDays],
        ['Дни в отпуск:', summary.leaveDays]
      ]

      summaryData.forEach((row, index) => {
        const rowNum = summaryStartRow + index + 1
        worksheet.getCell(`A${rowNum}`).value = row[0]
        worksheet.getCell(`B${rowNum}`).value = row[1]
        worksheet.getCell(`A${rowNum}`).font = { bold: true }
      })

      // Add borders to data rows
      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber >= 5 && rowNumber < summaryStartRow) {
          row.alignment = { horizontal: 'left', vertical: 'middle' }
          row.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          }
        }
      })

      const buffer = await workbook.xlsx.writeBuffer()
      const base64 = Buffer.from(buffer).toString('base64')

      return NextResponse.json({
        success: true,
        excel: base64,
        reportData,
        fileName: `absensio-poseshchaemost-${profile.first_name}-${profile.last_name}-${startDate}-${endDate}.xlsx`
      })
    } else {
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
    }

  } catch (error) {
    console.error('Error generating report:', error)
    return NextResponse.json(
      { error: 'Failed to generate report' },
      { status: 500 }
    )
  }
}