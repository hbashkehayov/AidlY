'use client'

import { useState, useEffect } from 'react'
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday, getDay } from 'date-fns'
import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { createClient } from '@/lib/supabase/client'
import { type LeaveRequest } from '@/lib/types'
import { cn } from '@/lib/utils'
import { CalendarDaySidebar } from './calendar-day-sidebar'
import { CalendarContextMenu } from './calendar-context-menu'

interface LeaveCalendarProps {
  // Pass current user for role-based UI restrictions
  currentUser?: {
    id: string
    role: string
    full_name: string
  }
}


export function LeaveCalendar({ currentUser }: LeaveCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [leaves, setLeaves] = useState<LeaveRequest[]>([])
  const [pendingLeaves, setPendingLeaves] = useState<LeaveRequest[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [holidays, setHolidays] = useState<Array<{ date: string; name: string; description?: string }>>([])
  const [isMonthYearSelectorOpen, setIsMonthYearSelectorOpen] = useState(false)
  const [contextMenu, setContextMenu] = useState<{
    isOpen: boolean
    position: { x: number; y: number }
    date: Date | null
    leaves: LeaveRequest[]
    holiday?: { date: string; name: string; description?: string } | null
  }>({
    isOpen: false,
    position: { x: 0, y: 0 },
    date: null,
    leaves: [],
    holiday: null
  })
  const [editingLeave, setEditingLeave] = useState<LeaveRequest | null>(null)

  const supabase = createClient()

  useEffect(() => {
    fetchLeaves()
    fetchPendingLeaves()
    fetchHolidays()
  }, [currentMonth, currentUser])

  const fetchLeaves = async () => {
    setIsLoading(true)

    try {
      const monthStart = startOfMonth(currentMonth)
      const monthEnd = endOfMonth(currentMonth)

      // Build query based on user role with explicit team filtering
      let query = supabase
        .from('leave_requests')
        .select(`
          *,
          user:profiles!leave_requests_user_id_fkey(full_name, team_id)
        `)
        .eq('status', 'approved')
        .lte('start_date', format(monthEnd, 'yyyy-MM-dd'))
        .gte('end_date', format(monthStart, 'yyyy-MM-dd'))

      // Add explicit role-based filtering
      if (currentUser) {
        if (currentUser.role === 'employee') {
          // Employees see only their own leaves
          query = query.eq('user_id', currentUser.id)
        } else if (currentUser.role === 'team_lead' || currentUser.role === 'team_leader') {
          // Team leaders see only their team members' leaves
          // Get the current user's profile to find their team_id
          const { data: currentUserProfile } = await supabase
            .from('profiles')
            .select('team_id')
            .eq('id', currentUser.id)
            .single()

          if (currentUserProfile && currentUserProfile.team_id) {
            // Get all users in the same team (excluding the team leader themselves if needed)
            const { data: teamMembers } = await supabase
              .from('profiles')
              .select('id')
              .eq('team_id', currentUserProfile.team_id)

            if (teamMembers && teamMembers.length > 0) {
              const teamMemberIds = teamMembers.map(member => member.id)
              query = query.in('user_id', teamMemberIds)
            } else {
              // If no team members, return empty array immediately
              setLeaves([])
              return
            }
          } else {
            // If user has no team, return empty array immediately
            setLeaves([])
            return
          }
        }
        // For admins and accountants, show all approved leaves (no additional filtering)
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching leaves:', error)
        return
      }

      setLeaves(data || [])
    } catch (error) {
      console.error('Error in fetchLeaves:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const fetchPendingLeaves = async () => {
    if (!currentUser) return

    try {
      const monthStart = startOfMonth(currentMonth)
      const monthEnd = endOfMonth(currentMonth)

      // Fetch only the current user's pending requests
      const { data, error } = await supabase
        .from('leave_requests')
        .select(`
          *,
          user:profiles!leave_requests_user_id_fkey(full_name, team_id)
        `)
        .eq('status', 'pending')
        .eq('user_id', currentUser.id)
        .lte('start_date', format(monthEnd, 'yyyy-MM-dd'))
        .gte('end_date', format(monthStart, 'yyyy-MM-dd'))

      if (error) {
        console.error('Error fetching pending leaves:', error)
        return
      }

      setPendingLeaves(data || [])
    } catch (error) {
      console.error('Error fetching pending leaves:', error)
    }
  }

  const fetchHolidays = async () => {
    try {
      const monthStart = startOfMonth(currentMonth)
      const monthEnd = endOfMonth(currentMonth)

      const { data, error } = await supabase
        .from('holidays')
        .select('date, name, description')
        .gte('date', format(monthStart, 'yyyy-MM-dd'))
        .lte('date', format(monthEnd, 'yyyy-MM-dd'))

      if (error) {
        console.error('Error fetching holidays:', error)
        return
      }

      setHolidays(data || [])
    } catch (error) {
      console.error('Error fetching holidays:', error)
    }
  }

  const getDaysInMonth = () => {
    const start = startOfMonth(currentMonth)
    const end = endOfMonth(currentMonth)

    // Get the start of the week for the first day of the month (Monday-based)
    const firstDayOfMonth = start
    const dayOfWeek = getDay(firstDayOfMonth)

    // Calculate how many empty cells we need before the first day
    // If dayOfWeek is 0 (Sunday), we need 6 empty cells
    // If dayOfWeek is 1 (Monday), we need 0 empty cells
    // If dayOfWeek is 2 (Tuesday), we need 1 empty cell, etc.
    const emptyCellsBefore = dayOfWeek === 0 ? 6 : dayOfWeek - 1

    // Create array of days with null padding
    const daysInMonth = eachDayOfInterval({ start, end })
    const paddingBefore = Array(emptyCellsBefore).fill(null)

    return [...paddingBefore, ...daysInMonth]
  }

  const getLeavesForDay = (date: Date) => {
    const holiday = getHolidayForDate(date)

    // Don't show leaves on weekends or actual holidays from database
    if (isWeekendDay(date) || holiday) {
      return []
    }

    const dayLeaves = leaves.filter(leave => {
      // Compare using date strings to avoid timezone/time issues
      const currentDateStr = format(date, 'yyyy-MM-dd')
      const leaveStartStr = leave.start_date
      const leaveEndStr = leave.end_date

      // Check if the date falls within the leave period (inclusive)
      const isWithinRange = currentDateStr >= leaveStartStr && currentDateStr <= leaveEndStr

      return isWithinRange && !holiday
    })

    return dayLeaves
  }

  const getPendingLeavesForDay = (date: Date) => {
    const pendingDayLeaves = pendingLeaves.filter(leave => {
      // Compare using date strings to avoid timezone/time issues
      const currentDateStr = format(date, 'yyyy-MM-dd')
      const leaveStartStr = leave.start_date
      const leaveEndStr = leave.end_date

      // Check if the date falls within the leave period (inclusive)
      const isWithinRange = currentDateStr >= leaveStartStr && currentDateStr <= leaveEndStr

      return isWithinRange
    })

    return pendingDayLeaves
  }

  const navigateMonth = (direction: 'prev' | 'next') => {
    setCurrentMonth(prev => {
      const newMonth = new Date(prev)
      if (direction === 'prev') {
        newMonth.setMonth(prev.getMonth() - 1)
      } else {
        newMonth.setMonth(prev.getMonth() + 1)
      }
      return newMonth
    })
  }

  const handleMonthChange = (monthIndex: string) => {
    setCurrentMonth(prev => {
      const newDate = new Date(prev)
      newDate.setMonth(parseInt(monthIndex))
      return newDate
    })
    setIsMonthYearSelectorOpen(false)
  }

  const handleYearChange = (year: string) => {
    setCurrentMonth(prev => {
      const newDate = new Date(prev)
      newDate.setFullYear(parseInt(year))
      return newDate
    })
    setIsMonthYearSelectorOpen(false)
  }

  // Generate years for the dropdown (current year ± 10 years)
  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 21 }, (_, i) => currentYear - 10 + i)

  // Month names for the dropdown
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]

  const days = getDaysInMonth()
  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

  // Helper function to check if a day is Saturday or Sunday
  const isWeekendDay = (date: Date | null) => {
    if (!date) return false
    const dayOfWeek = date.getDay()
    return dayOfWeek === 0 || dayOfWeek === 6 // 0 = Sunday, 6 = Saturday
  }

  // Check if a date has a holiday
  const getHolidayForDate = (date: Date | null) => {
    if (!date) return null
    const dateStr = format(date, 'yyyy-MM-dd')

    return holidays.find(h => h.date === dateStr)
  }

  const handleDayClick = (date: Date) => {
    setSelectedDate(date)
    setIsSidebarOpen(true)
  }

  const handleDayRightClick = (event: React.MouseEvent, date: Date) => {
    event.preventDefault()
    const dayLeaves = getLeavesForDay(date)
    const holiday = getHolidayForDate(date)

    if (dayLeaves.length > 0 || holiday) {
      setContextMenu({
        isOpen: true,
        position: { x: event.clientX, y: event.clientY },
        date: date,
        leaves: dayLeaves,
        holiday: holiday
      })
    }
  }

  const handleContextMenuClose = () => {
    setContextMenu({
      isOpen: false,
      position: { x: 0, y: 0 },
      date: null,
      leaves: [],
      holiday: null
    })
  }


  const handleHolidayAdded = () => {
    fetchHolidays()
    fetchLeaves()
  }

  return (
    <>
    <Card className="w-full">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Popover open={isMonthYearSelectorOpen} onOpenChange={setIsMonthYearSelectorOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  className="text-2xl font-bold hover:bg-muted p-2 h-auto flex items-center gap-2"
                >
                  {format(currentMonth, 'MMMM yyyy')}
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80" align="start">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Month</label>
                    <Select
                      value={currentMonth.getMonth().toString()}
                      onValueChange={handleMonthChange}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {months.map((month, index) => (
                          <SelectItem key={index} value={index.toString()}>
                            {month}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Year</label>
                    <Select
                      value={currentMonth.getFullYear().toString()}
                      onValueChange={handleYearChange}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {years.map((year) => (
                          <SelectItem key={year} value={year.toString()}>
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex justify-end pt-2 border-t">
                    <Button
                      size="sm"
                      onClick={() => {
                        setCurrentMonth(new Date())
                        setIsMonthYearSelectorOpen(false)
                      }}
                    >
                      Go to Today
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateMonth('prev')}
              disabled={isLoading}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentMonth(new Date())}
              disabled={isLoading}
            >
              Today
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateMonth('next')}
              disabled={isLoading}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-7 gap-2">
          {/* Week day headers */}
          {weekDays.map(day => (
            <div
              key={day}
              className="p-2 text-center text-sm font-medium text-muted-foreground border-b"
            >
              {day}
            </div>
          ))}

          {/* Calendar days */}
          {days.map((day, index) => {
            // Handle empty cells for alignment
            if (!day) {
              return (
                <div
                  key={`empty-${index}`}
                  className="min-h-[100px] p-2"
                />
              )
            }

            const dayLeaves = getLeavesForDay(day)
            const dayPendingLeaves = getPendingLeavesForDay(day)
            const isCurrentMonth = isSameMonth(day, currentMonth)
            const isTodayDate = isToday(day)
            const isWeekendDayFlag = isWeekendDay(day)
            const holiday = getHolidayForDate(day)
            // Holidays can occur on any day, including weekends
            const isHoliday = holiday !== null && holiday !== undefined && typeof holiday === 'object' && holiday.name




            return (
              <div
                key={day.toISOString()}
                onClick={() => handleDayClick(day)}
                onContextMenu={(e) => handleDayRightClick(e, day)}
                className={
                  // Start with base classes
                  'min-h-[100px] p-2 rounded-lg transition-colors cursor-pointer hover:shadow-md border relative ' +

                  // Determine background and border based on priority
                  // PRIORITY 1: Holiday (can be on any day, including weekends)
                  (isHoliday && holiday ?
                    'bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800 ' :

                    // PRIORITY 2: Weekend (only if not a holiday)
                    isWeekendDayFlag ?
                      'bg-gray-100/50 dark:bg-gray-900/50 border-black dark:border-gray-400 ' :

                    // PRIORITY 3: Days with leaves (only if not weekend and not holiday)
                    dayLeaves.length > 0 ?
                      'bg-gradient-to-br from-white to-gray-50 dark:from-gray-950 dark:to-gray-900 border-black dark:border-gray-400 ' :

                    // PRIORITY 4: Regular days
                    (isCurrentMonth ?
                      'bg-white dark:bg-gray-950 border-black dark:border-gray-400 hover:bg-gray-50 dark:hover:bg-gray-900/50 ' :
                      'bg-gray-50/50 dark:bg-gray-900/30 text-muted-foreground border-black dark:border-gray-400 '
                    )
                  ) +

                  // Today highlight ring
                  (isTodayDate ? 'ring-2 ring-blue-500 dark:ring-blue-400' : '')
                }
              >
                {/* Transparent pink overlay for pending leaves - only on working days */}
                {dayPendingLeaves.length > 0 && !isWeekendDayFlag && !isHoliday && (
                  <div className="absolute inset-0 bg-pink-300/20 dark:bg-pink-500/20 rounded-lg pointer-events-none" />
                )}

                <div className="flex items-center justify-between mb-1">
                  <span className={cn(
                    "text-sm font-medium",
                    isWeekendDayFlag && "text-gray-500 dark:text-gray-400",
                    isHoliday && "text-orange-800 dark:text-orange-400 font-bold"
                  )}>
                    {format(day, 'd')}
                  </span>
                  {isWeekendDayFlag && (
                    <span className="text-[10px] text-gray-400 dark:text-gray-600 uppercase">
                      Weekend
                    </span>
                  )}
                  {dayPendingLeaves.length > 0 && !isWeekendDayFlag && !isHoliday && (
                    <span className="text-[10px] text-pink-600 dark:text-pink-400 font-medium">
                      Pending
                    </span>
                  )}
                </div>

                {/* Holiday name - positioned below day number, above leaves */}
                {isHoliday && holiday && (
                  <div className="mb-2">
                    <span className="text-[9px] text-orange-700 dark:text-orange-300 font-medium uppercase tracking-wide bg-orange-100 dark:bg-orange-900/30 px-1 py-0.5 rounded" title={holiday.name}>
                      {holiday.name.length > 10 ? `${holiday.name.substring(0, 10)}...` : holiday.name}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap gap-1 mt-2">
                  {/* Show pending leaves first with pink indicator - only on working days */}
                  {!isWeekendDayFlag && !isHoliday && dayPendingLeaves
                    .map(leave => (
                      <div
                        key={`pending-${leave.id}`}
                        className="w-2.5 h-2.5 rounded-full ring-2 ring-pink-400 bg-pink-200 dark:bg-pink-600"
                        title={`Your pending ${leave.type} leave request`}
                      />
                    ))}

                  {/* Then show approved leaves */}
                  {dayLeaves
                    .sort((a, b) => {
                      // Sort by leave type to group same colors together
                      const typeOrder = ['paid', 'unpaid', 'sick', 'maternity', 'paternity', 'emergency'];
                      return typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type);
                    })
                    .map(leave => (
                      <div
                        key={leave.id}
                        className={cn('w-2.5 h-2.5 rounded-full shadow-sm', {
                          'bg-blue-500': leave.type === 'paid',
                          'bg-gray-500': leave.type === 'unpaid',
                          'bg-red-500': leave.type === 'sick',
                          'bg-purple-500': leave.type === 'maternity',
                          'bg-indigo-500': leave.type === 'paternity',
                          'bg-orange-500': leave.type === 'emergency'
                        })}
                        title={`${leave.user?.full_name || 'Unknown'} - ${leave.type} leave`}
                      />
                    ))}
                </div>
              </div>
            )
          })}
        </div>

        {/* Legend and Stats */}
        <div className="mt-6 border-t pt-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Calendar Legend</h3>
            <div className="text-sm text-muted-foreground">
              Total approved leaves this month: <span className="font-semibold">{leaves.length}</span>
              {pendingLeaves.length > 0 && (
                <span className="ml-3">
                  Your pending: <span className="font-semibold text-pink-600">{pendingLeaves.length}</span>
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-3 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded border-2 bg-gray-100/50 border-gray-200" />
              <span className="text-sm text-gray-600 dark:text-gray-400">Weekend</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded border-2 bg-orange-50 border-orange-200" />
              <span className="text-sm text-gray-600 dark:text-gray-400">Holiday</span>
            </div>
            {pendingLeaves.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded ring-2 ring-pink-400 bg-pink-200 dark:bg-pink-600" />
                <span className="text-sm text-gray-600 dark:text-gray-400">Your Pending Request</span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            {[
              { type: 'paid', color: 'bg-blue-500' },
              { type: 'unpaid', color: 'bg-gray-500' },
              { type: 'sick', color: 'bg-red-500' },
              { type: 'maternity', color: 'bg-purple-500' },
              { type: 'paternity', color: 'bg-indigo-500' },
              { type: 'emergency', color: 'bg-orange-500' }
            ].map(({ type, color }) => (
              <div key={type} className="flex items-center gap-2">
                <div className={cn('w-4 h-4 rounded', color)} />
                <span className="text-sm font-medium capitalize text-gray-700 dark:text-gray-300">
                  {type} Leave
                </span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>

    {/* Calendar Day Sidebar */}
    <CalendarDaySidebar
      selectedDate={selectedDate}
      isOpen={isSidebarOpen}
      onClose={() => setIsSidebarOpen(false)}
      onHolidayAdded={handleHolidayAdded}
      editingLeave={editingLeave}
      onLeaveUpdated={() => {
        fetchLeaves()
        setEditingLeave(null)
      }}
      onEditLeave={(leave) => {
        setEditingLeave(leave)
      }}
      currentUser={currentUser}
    />

    {/* Context Menu */}
    <CalendarContextMenu
      isOpen={contextMenu.isOpen}
      position={contextMenu.position}
      selectedDate={contextMenu.date}
      leaves={contextMenu.leaves}
      holiday={contextMenu.holiday}
      onClose={handleContextMenuClose}
    />
    </>
  )
}