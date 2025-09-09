'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select, SelectItem } from '@/components/ui/select'
import { LineChart, PieChart } from '@/components/ui/charts'
import { Badge } from '@/components/ui/badge'
import { 
  Download, 
  Filter,
  RefreshCw,
  TrendingUp,
  PieChartIcon,
  FileText,
  Calendar
} from 'lucide-react'

interface LeaveRequest {
  id: string
  user_id: string
  type: 'paid' | 'unpaid' | 'sick'
  start_date: string
  end_date: string
  status: 'pending' | 'approved' | 'rejected'
  note?: string
  created_at: string
  approved_at?: string
  profiles?: {
    full_name?: string
    email: string
    teams?: {
      name: string
    }
  }
  approver?: {
    full_name?: string
    email: string
  }
  working_days?: number
}

interface ReportsData {
  monthlyTrend: Array<{
    month: string
    approved: number
    rejected: number
    pending: number
  }>
  leaveByType: Array<{
    type: string
    count: number
    color: string
  }>
  allRequests: LeaveRequest[]
  dateRange: {
    start: string
    end: string
  }
}

export default function ReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState('6months')
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    fetchReportsData()
  }, [period])

  const fetchReportsData = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/reports/simplified?period=${period}`)
      const result = await response.json()
      
      if (response.ok) {
        console.log('Reports data received:', result.data)
        setData(result.data)
      } else {
        console.error('Failed to fetch reports data:', result.error)
      }
    } catch (error) {
      console.error('Error fetching reports data:', error)
    } finally {
      setLoading(false)
    }
  }

  const exportReports = async (format: 'pdf' | 'excel') => {
    if (!data) return
    
    setExporting(true)
    try {
      const response = await fetch('/api/reports/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          format,
          period,
          data: {
            monthlyTrend: data.monthlyTrend,
            leaveByType: data.leaveByType,
            allRequests: data.allRequests,
            dateRange: data.dateRange
          }
        }),
      })

      if (response.ok) {
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `leave-reports-${new Date().toISOString().split('T')[0]}.${format === 'excel' ? 'xlsx' : 'pdf'}`
        document.body.appendChild(a)
        a.click()
        window.URL.revokeObjectURL(url)
        document.body.removeChild(a)
      }
    } catch (error) {
      console.error('Error exporting reports:', error)
    } finally {
      setExporting(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const colors = {
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
      pending: 'bg-yellow-100 text-yellow-800'
    }
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800'
  }

  const getTypeLabel = (type: string) => {
    const labels = {
      paid: 'Paid Leave',
      unpaid: 'Unpaid Leave',
      sick: 'Sick Leave'
    }
    return labels[type as keyof typeof labels] || type
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading reports...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-6 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Leave Reports</h1>
          {data && (
            <p className="text-gray-600 mt-2">
              Period: {new Date(data.dateRange.start).toLocaleDateString()} - {new Date(data.dateRange.end).toLocaleDateString()}
            </p>
          )}
        </div>
        
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => fetchReportsData()}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          <Button 
            variant="outline" 
            onClick={() => exportReports('excel')}
            disabled={exporting || !data}
          >
            <Download className="w-4 h-4 mr-2" />
            Excel
          </Button>
          <Button 
            variant="outline" 
            onClick={() => exportReports('pdf')}
            disabled={exporting || !data}
          >
            <Download className="w-4 h-4 mr-2" />
            PDF
          </Button>
        </div>
      </div>

      {/* Period Filter */}
      <div className="flex items-center gap-4 mb-6">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-500" />
          <span className="text-sm font-medium text-gray-700">Time Period:</span>
        </div>
        
        <div className="min-w-[180px]">
          <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
            <SelectItem value="1month">Last Month</SelectItem>
            <SelectItem value="3months">Last 3 Months</SelectItem>
            <SelectItem value="6months">Last 6 Months</SelectItem>
            <SelectItem value="12months">Last 12 Months</SelectItem>
            <SelectItem value="all">All Time</SelectItem>
          </Select>
        </div>
      </div>

      {data && (
        <>
          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {/* Leave Requests Trend */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Leave Requests Trend
                </CardTitle>
              </CardHeader>
              <CardContent>
                <LineChart data={data.monthlyTrend} />
              </CardContent>
            </Card>

            {/* Leave Distribution by Type */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PieChartIcon className="w-5 h-5" />
                  Leave Distribution by Type
                </CardTitle>
              </CardHeader>
              <CardContent>
                <PieChart data={data.leaveByType} />
                <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  {data.leaveByType.map((item) => (
                    <div key={item.type} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-3 h-3 rounded-full" 
                          style={{ backgroundColor: item.color }}
                        ></div>
                        <span className="capitalize">{item.type}</span>
                      </div>
                      <span className="font-semibold">{item.count}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* All Leave Requests Table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                All Leave Requests ({data.allRequests.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">Employee</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">Team</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">Type</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">Period</th>
                      <th className="text-center py-3 px-4 font-semibold text-gray-700">Days</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">Status</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">Submitted</th>
                      <th className="text-left py-3 px-4 font-semibold text-gray-700">Approved By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.allRequests.map((request) => (
                      <tr key={request.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div>
                            <div className="font-medium text-gray-900">
                              {request.profiles?.full_name || 'N/A'}
                            </div>
                            <div className="text-sm text-gray-500">
                              {request.profiles?.email}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-gray-700">
                          {request.profiles?.teams?.name || '-'}
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="capitalize">
                            {getTypeLabel(request.type)}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-gray-700">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span className="text-sm">
                              {new Date(request.start_date).toLocaleDateString()} - {new Date(request.end_date).toLocaleDateString()}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center font-semibold text-gray-900">
                          {request.working_days || '-'}
                        </td>
                        <td className="py-3 px-4">
                          <Badge className={getStatusBadge(request.status)}>
                            {request.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-gray-700 text-sm">
                          {new Date(request.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-gray-700 text-sm">
                          {request.approver?.full_name || request.approver?.email || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {data.allRequests.length === 0 && (
                <div className="text-center py-12 text-gray-500">
                  No leave requests found for the selected period.
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}