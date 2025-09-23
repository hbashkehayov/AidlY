import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server-typed'
import { getUser } from '@/lib/auth/auth-utils'
import ExcelJS from 'exceljs'
import { renderToBuffer } from '@react-pdf/renderer'
import { ReportsPDFDocument } from '@/lib/pdf/reports-pdf'

export async function POST(request: NextRequest) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    
    // Check permissions
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!userProfile || !['admin', 'team_leader', 'accountant'].includes(userProfile.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    const { format, period, data } = await request.json()

    if (format === 'excel') {
      return await generateExcelReport(data, period)
    } else if (format === 'pdf') {
      return await generatePDFReport(data, period)
    } else {
      return NextResponse.json(
        { error: 'Invalid format. Use "excel" or "pdf"' },
        { status: 400 }
      )
    }
  } catch (error) {
    console.error('Export error:', error)
    return NextResponse.json(
      { error: 'Failed to generate export' },
      { status: 500 }
    )
  }
}

async function generateExcelReport(data: any, period: string) {
  const workbook = new ExcelJS.Workbook()
  
  // Set workbook properties
  workbook.creator = 'Absensio'
  workbook.lastModifiedBy = 'Absensio System'
  workbook.created = new Date()
  workbook.modified = new Date()

  // Add Summary Sheet
  const summarySheet = workbook.addWorksheet('Summary', {
    properties: { tabColor: { argb: 'FF1E40AF' } }
  })

  // Summary Header
  summarySheet.mergeCells('A1:H1')
  summarySheet.getCell('A1').value = 'Leave Reports Summary'
  summarySheet.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FF1E40AF' } }
  summarySheet.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' }
  
  summarySheet.mergeCells('A2:H2')
  summarySheet.getCell('A2').value = `Period: ${new Date(data.dateRange.start).toLocaleDateString()} - ${new Date(data.dateRange.end).toLocaleDateString()}`
  summarySheet.getCell('A2').alignment = { horizontal: 'center' }
  
  // Leave Distribution Summary
  summarySheet.getCell('A4').value = 'Leave Distribution by Type'
  summarySheet.getCell('A4').font = { size: 14, bold: true }
  
  summarySheet.getCell('A5').value = 'Type'
  summarySheet.getCell('B5').value = 'Count'
  summarySheet.getCell('C5').value = 'Percentage'
  
  const totalRequests = data.leaveByType.reduce((sum: number, item: any) => sum + item.count, 0)
  
  data.leaveByType.forEach((item: any, index: number) => {
    const row = index + 6
    summarySheet.getCell(`A${row}`).value = item.type.charAt(0).toUpperCase() + item.type.slice(1) + ' Leave'
    summarySheet.getCell(`B${row}`).value = item.count
    summarySheet.getCell(`C${row}`).value = totalRequests > 0 ? `${((item.count / totalRequests) * 100).toFixed(1)}%` : '0%'
  })

  // Style the summary headers
  ;['A5', 'B5', 'C5'].forEach(cell => {
    summarySheet.getCell(cell).font = { bold: true }
    summarySheet.getCell(cell).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    }
  })

  // Add Monthly Trend Sheet
  const trendSheet = workbook.addWorksheet('Monthly Trend', {
    properties: { tabColor: { argb: 'FF10B981' } }
  })

  trendSheet.getCell('A1').value = 'Monthly Leave Requests Trend'
  trendSheet.getCell('A1').font = { size: 14, bold: true }
  
  trendSheet.getCell('A3').value = 'Month'
  trendSheet.getCell('B3').value = 'Approved'
  trendSheet.getCell('C3').value = 'Rejected'
  trendSheet.getCell('D3').value = 'Pending'
  trendSheet.getCell('E3').value = 'Total'

  data.monthlyTrend.forEach((item: any, index: number) => {
    const row = index + 4
    trendSheet.getCell(`A${row}`).value = item.month
    trendSheet.getCell(`B${row}`).value = item.approved
    trendSheet.getCell(`C${row}`).value = item.rejected
    trendSheet.getCell(`D${row}`).value = item.pending
    trendSheet.getCell(`E${row}`).value = item.approved + item.rejected + item.pending
  })

  // Style trend headers
  ;['A3', 'B3', 'C3', 'D3', 'E3'].forEach(cell => {
    trendSheet.getCell(cell).font = { bold: true }
    trendSheet.getCell(cell).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE0E0E0' }
    }
  })

  // Add All Requests Sheet
  const requestsSheet = workbook.addWorksheet('All Leave Requests', {
    properties: { tabColor: { argb: 'FFEF4444' } }
  })

  // Headers for requests
  const headers = [
    'Employee Name',
    'Email',
    'Team',
    'Leave Type',
    'Start Date',
    'End Date',
    'Working Days',
    'Status',
    'Submitted Date',
    'Approved By',
    'Note'
  ]

  headers.forEach((header, index) => {
    const cell = requestsSheet.getCell(1, index + 1)
    cell.value = header
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E40AF' }
    }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
  })

  // Add request data
  data.allRequests.forEach((request: any, index: number) => {
    const row = index + 2
    requestsSheet.getCell(row, 1).value = request.profiles?.full_name || 'N/A'
    requestsSheet.getCell(row, 2).value = request.profiles?.email || 'N/A'
    requestsSheet.getCell(row, 3).value = request.profiles?.teams?.name || '-'
    requestsSheet.getCell(row, 4).value = request.type.charAt(0).toUpperCase() + request.type.slice(1)
    requestsSheet.getCell(row, 5).value = new Date(request.start_date).toLocaleDateString()
    requestsSheet.getCell(row, 6).value = new Date(request.end_date).toLocaleDateString()
    requestsSheet.getCell(row, 7).value = request.working_days || 0
    requestsSheet.getCell(row, 8).value = request.status.charAt(0).toUpperCase() + request.status.slice(1)
    requestsSheet.getCell(row, 9).value = new Date(request.created_at).toLocaleDateString()
    requestsSheet.getCell(row, 10).value = request.approver?.full_name || request.approver?.email || '-'
    requestsSheet.getCell(row, 11).value = request.note || '-'

    // Apply conditional formatting for status
    const statusCell = requestsSheet.getCell(row, 8)
    if (request.status === 'approved') {
      statusCell.font = { color: { argb: 'FF10B981' }, bold: true }
    } else if (request.status === 'rejected') {
      statusCell.font = { color: { argb: 'FFEF4444' }, bold: true }
    } else {
      statusCell.font = { color: { argb: 'FFF59E0B' }, bold: true }
    }
  })

  // Auto-fit columns
  requestsSheet.columns.forEach((_column, index) => {
    let maxLength = headers[index].length
    requestsSheet.getColumn(index + 1).eachCell({ includeEmpty: false }, (cell: any) => {
      const cellLength = cell.value ? cell.value.toString().length : 0
      if (cellLength > maxLength) {
        maxLength = cellLength
      }
    })
    requestsSheet.getColumn(index + 1).width = Math.min(maxLength + 2, 50)
  })

  // Generate buffer
  const buffer = await workbook.xlsx.writeBuffer()
  
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="leave-reports-${period}.xlsx"`
    }
  })
}

async function generatePDFReport(data: any, period: string) {
  const document = ReportsPDFDocument(data)
  const pdfBuffer = await renderToBuffer(document)
  
  return new NextResponse(pdfBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="leave-reports-${period}.pdf"`
    }
  })
}