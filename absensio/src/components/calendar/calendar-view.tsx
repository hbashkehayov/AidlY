'use client'

import { useState, useEffect } from 'react'
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  isSameMonth, 
  isToday,
  addMonths,
  subMonths,
  parseISO,
  isWithinInterval,
  startOfDay,
  endOfDay,
  getYear,
  getMonth,
  startOfWeek,
  endOfWeek,
  getDay
} from 'date-fns'
import { bg } from 'date-fns/locale'
import { getBulgarianHolidays, isWorkingDay } from '@/lib/utils/working-days'
import { 
  ChevronLeft, 
  ChevronRight, 
  Filter
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CalendarFilters } from './calendar-filters'
import { CalendarDay } from './calendar-day'
import { CalendarExport } from './calendar-export'
import { useAppCache } from '@/lib/contexts/app-cache-context'
import { CalendarSkeleton } from '@/components/ui/page-loader'
import { apiGet } from '@/lib/utils/api-client'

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

interface CalendarFilters {
  teamId: string | 'all'
  employeeId: string | 'all'
  leaveType: string | 'all'
}

interface Holiday {
  date: Date
  name: string
}

export function CalendarView() {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [filteredRequests, setFilteredRequests] = useState<LeaveRequest[]>([])
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [filters, setFilters] = useState<CalendarFilters>({
    teamId: 'all',
    employeeId: 'all',
    leaveType: 'all'
  })
  const [showFilters, setShowFilters] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)

  // Use cache for data
  const { 
    getUsers, 
    getTeams, 
    getLeaveRequestsForMonth,
    setLeaveRequestsForMonth,
    getCurrentUser,
    isLoading 
  } = useAppCache()

  const currentUser = getCurrentUser()
  const allTeams = getTeams()
  const allEmployees = getUsers()
  const loading = isLoading('leaveRequests') && initialLoading

  // Filter teams and employees based on user role
  const getVisibleTeams = () => {
    if (!currentUser) return []
    
    switch (currentUser.role) {
      case 'admin':
      case 'accountant':
        return allTeams
      case 'team_leader':
        return allTeams.filter(team => team.team_leader_id === currentUser.id || team.id === currentUser.team_id)
      case 'employee':
        return []
    }
    return []
  }

  const getVisibleEmployees = () => {
    if (!currentUser) return []
    
    switch (currentUser.role) {
      case 'admin':
      case 'accountant':
        return allEmployees.filter(emp => emp.full_name)
      case 'team_leader':
        return allEmployees.filter(emp => emp.team_id === currentUser.team_id && emp.full_name)
      case 'employee':
        return allEmployees.filter(emp => emp.id === currentUser.id && emp.full_name)
    }
    return []
  }

  const teams = getVisibleTeams()
  const employees = getVisibleEmployees()

  // Fetch calendar data
  useEffect(() => {
    fetchCalendarData()
    loadHolidays()
  }, [currentDate])

  // Get current month's leave requests
  const currentMonthKey = format(currentDate, 'yyyy-MM')
  const leaveRequests = getLeaveRequestsForMonth(currentMonthKey) || []

  // Apply filters
  useEffect(() => {
    applyFilters()
  }, [leaveRequests, filters])

  // Load holidays for current month
  const loadHolidays = () => {
    const year = getYear(currentDate)
    const month = getMonth(currentDate)
    const yearHolidays = getBulgarianHolidays(year)
    
    // Filter holidays for current month
    const monthHolidays = yearHolidays.filter(holiday => 
      holiday.date.getMonth() === month
    )
    
    setHolidays(monthHolidays)
  }

  const fetchCalendarData = async () => {
    if (!currentUser) return
    
    const cacheKey = format(currentDate, 'yyyy-MM')
    
    // Check if data exists in cache
    if (leaveRequests.length > 0) {
      setInitialLoading(false)
      return
    }

    try {
      // Get date range for current month view
      const startDate = startOfMonth(currentDate)
      const endDate = endOfMonth(currentDate)
      
      // Build API parameters based on user role
      const params: any = {
        start_date: format(startDate, 'yyyy-MM-dd'),
        end_date: format(endDate, 'yyyy-MM-dd'),
        status: 'approved'
      }

      // Apply role-based filtering
      switch (currentUser.role) {
        case 'employee':
          // Employees see only their own requests
          params.user_id = currentUser.id
          break
        case 'team_leader':
          // Team leaders see only their team members' requests
          if (currentUser.team_id) {
            params.team_id = currentUser.team_id
          }
          break
        case 'admin':
        case 'accountant':
          // Admins and accountants see all requests (no additional filtering)
          break
      }
      
      // Fetch leave requests for current month
      const data = await apiGet('/api/leave-requests', { params })
      
      const requests = data.data || []
      // Store in cache
      setLeaveRequestsForMonth(cacheKey, requests)
    } catch (error) {
      console.error('Error fetching calendar data:', error)
    } finally {
      setInitialLoading(false)
    }
  }

  const applyFilters = () => {
    let filtered = leaveRequests

    // Filter by team
    if (filters.teamId !== 'all') {
      filtered = filtered.filter(request => request.profiles.team_id === filters.teamId)
    }

    // Filter by employee
    if (filters.employeeId !== 'all') {
      filtered = filtered.filter(request => request.user_id === filters.employeeId)
    }

    // Filter by leave type
    if (filters.leaveType !== 'all') {
      filtered = filtered.filter(request => request.type === filters.leaveType)
    }

    setFilteredRequests(filtered)
  }

  const getLeaveRequestsForDay = (date: Date) => {
    // Only show leave requests on working days (exclude weekends and holidays)
    const year = getYear(date)
    const holidaysList = getBulgarianHolidays(year)
    
    if (!isWorkingDay(date, holidaysList)) {
      return []
    }
    
    return filteredRequests.filter(request => {
      const startDate = startOfDay(parseISO(request.start_date))
      const endDate = endOfDay(parseISO(request.end_date))
      return isWithinInterval(date, { start: startDate, end: endDate })
    })
  }

  const getLeaveTypeColor = (type: string) => {
    switch (type) {
      case 'paid':
        return 'bg-green-100 text-green-800 border-green-200'
      case 'unpaid':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'sick':
        return 'bg-red-100 text-red-800 border-red-200'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getLeaveTypeLabel = (type: string) => {
    switch (type) {
      case 'paid':
        return 'Paid Leave'
      case 'unpaid':
        return 'Unpaid Leave'
      case 'sick':
        return 'Sick Leave'
      default:
        return type
    }
  }

  const navigateMonth = (direction: 'prev' | 'next') => {
    setCurrentDate(prev => direction === 'prev' ? subMonths(prev, 1) : addMonths(prev, 1))
  }

  const resetToToday = () => {
    setCurrentDate(new Date())
  }

  const monthStart = startOfMonth(currentDate)
  const monthEnd = endOfMonth(currentDate)
  
  // Get the first day of the week for the month start (week starts on Monday)
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 }) // 1 = Monday
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 })
  
  // Get all days to display in the calendar grid
  const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd })

  if (loading) {
    return <CalendarSkeleton />
  }

  return (
    <div className="space-y-6">
      {/* Calendar Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigateMonth('prev')}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          
          <h2 className="text-2xl font-semibold min-w-[200px] text-center">
            {format(currentDate, 'MMMM yyyy', { locale: bg })}
          </h2>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigateMonth('next')}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={resetToToday}
            className="ml-2"
          >
            Today
          </Button>
        </div>

        <div className="flex gap-2">
          {/* Hide filters button for employees since they have no meaningful filters */}
          {currentUser?.role !== 'employee' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter className="h-4 w-4 mr-2" />
              Filters
            </Button>
          )}
          
          <CalendarExport 
            leaveRequests={filteredRequests}
            currentDate={currentDate}
          />
        </div>
      </div>

      {/* Filters */}
      {showFilters && (
        <CalendarFilters
          filters={filters}
          onFiltersChange={setFilters}
          teams={teams}
          employees={employees}
          currentUser={currentUser}
        />
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-4 p-4 bg-gray-50 rounded-lg">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-green-100 border border-green-200 rounded"></div>
          <span className="text-sm">Paid Leave</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-yellow-100 border border-yellow-200 rounded"></div>
          <span className="text-sm">Unpaid Leave</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-red-100 border border-red-200 rounded"></div>
          <span className="text-sm">Sick Leave</span>
        </div>
      </div>

      {/* Calendar Grid */}
      <Card className="p-6">
        {/* Day headers */}
        <div className="grid grid-cols-7 mb-4">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
            <div key={day} className="p-2 text-center font-medium text-gray-600">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar days */}
        <div className="grid grid-cols-7 gap-1">
          {calendarDays.map((day) => {
            const dayLeaveRequests = getLeaveRequestsForDay(day)
            const isCurrentMonth = isSameMonth(day, currentDate)
            const isTodayDate = isToday(day)
            const dayHoliday = holidays.find(h => isSameMonth(h.date, day) && h.date.getDate() === day.getDate())

            return (
              <CalendarDay
                key={day.toISOString()}
                date={day}
                leaveRequests={dayLeaveRequests}
                holiday={dayHoliday}
                isCurrentMonth={isCurrentMonth}
                isToday={isTodayDate}
                getLeaveTypeColor={getLeaveTypeColor}
                getLeaveTypeLabel={getLeaveTypeLabel}
              />
            )
          })}
        </div>
      </Card>

      {/* Summary */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Monthly Summary</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="text-center p-4 bg-green-50 rounded-lg">
            <div className="text-2xl font-bold text-green-600">
              {filteredRequests.filter(r => r.type === 'paid').length}
            </div>
            <div className="text-sm text-green-600">Paid Leave</div>
          </div>
          <div className="text-center p-4 bg-yellow-50 rounded-lg">
            <div className="text-2xl font-bold text-yellow-600">
              {filteredRequests.filter(r => r.type === 'unpaid').length}
            </div>
            <div className="text-sm text-yellow-600">Unpaid Leave</div>
          </div>
          <div className="text-center p-4 bg-red-50 rounded-lg">
            <div className="text-2xl font-bold text-red-600">
              {filteredRequests.filter(r => r.type === 'sick').length}
            </div>
            <div className="text-sm text-red-600">Sick Leave</div>
          </div>
        </div>
      </Card>
    </div>
  )
}