'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { bg } from 'date-fns/locale'
import { Download, FileText, FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface LeaveRequest {
  id: string
  user_id: string
  start_date: string
  end_date: string
  type: 'paid' | 'unpaid' | 'sick'
  status: 'approved'
  profiles: {
    full_name: string
    team_id: string
    teams?: {
      name: string
    }
  }
}

interface CalendarExportProps {
  leaveRequests: LeaveRequest[]
  currentDate: Date
}

export function CalendarExport({ leaveRequests, currentDate }: CalendarExportProps) {
  const [exporting, setExporting] = useState(false)

  const exportToPDF = async () => {
    try {
      setExporting(true)
      
      const monthYear = format(currentDate, 'yyyy-MM')
      const displayMonth = format(currentDate, 'MMMM yyyy', { locale: bg })
      
      const response = await fetch('/api/generate-report', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'calendar',
          month: monthYear,
          title: `Absence Calendar - ${displayMonth}`,
          data: leaveRequests
        })
      })

      if (!response.ok) {
        throw new Error('Failed to generate PDF')
      }

      // Download the PDF
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.style.display = 'none'
      a.href = url
      a.download = `calendar-absences-${monthYear}.pdf`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      
    } catch (error) {
      console.error('Error exporting PDF:', error)
      alert('Error generating PDF file')
    } finally {
      setExporting(false)
    }
  }

  const exportToExcel = async () => {
    try {
      setExporting(true)
      
      const monthYear = format(currentDate, 'yyyy-MM')
      
      const response = await fetch('/api/reports/absence-export', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          format: 'excel',
          month: monthYear,
          data: leaveRequests
        })
      })

      if (!response.ok) {
        throw new Error('Failed to generate Excel')
      }

      // Download the Excel file
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.style.display = 'none'
      a.href = url
      a.download = `calendar-absences-${monthYear}.xlsx`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      
    } catch (error) {
      console.error('Error exporting Excel:', error)
      alert('Error generating Excel file')
    } finally {
      setExporting(false)
    }
  }

  const printCalendar = () => {
    window.print()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button 
          variant="outline" 
          size="sm"
          disabled={exporting}
        >
          <Download className="h-4 w-4 mr-2" />
          {exporting ? 'Exporting...' : 'Export'}
        </Button>
      </DropdownMenuTrigger>
      
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={exportToPDF} disabled={exporting}>
          <FileText className="h-4 w-4 mr-2" />
          Export PDF
        </DropdownMenuItem>
        
        <DropdownMenuItem onClick={exportToExcel} disabled={exporting}>
          <FileSpreadsheet className="h-4 w-4 mr-2" />
          Export Excel
        </DropdownMenuItem>
        
        <DropdownMenuItem onClick={printCalendar}>
          <FileText className="h-4 w-4 mr-2" />
          Print
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}