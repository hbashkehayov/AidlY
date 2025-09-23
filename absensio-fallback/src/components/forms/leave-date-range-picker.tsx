'use client'

import * as React from 'react'
import { format, isWeekend, isSameDay, eachDayOfInterval, startOfMonth, endOfMonth, addMonths } from 'date-fns'
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { DateRange } from 'react-day-picker'

import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { isWorkingDay, type Holiday } from '@/lib/utils/working-days'

interface LeaveDateRangePickerProps {
  date?: DateRange
  onDateChange?: (date: DateRange | undefined) => void
  placeholder?: string
  className?: string
  disabled?: boolean
  holidays?: Holiday[]
  existingLeaves?: Array<{
    start_date: string
    end_date: string
    type: string
    status: string
  }>
  presets?: Array<{
    label: string
    value: () => DateRange
  }>
}

// Custom Caption Component
function CustomCaption({ month, onMonthChange }: { month: Date; onMonthChange: (date: Date) => void }) {
  const [isOpen, setIsOpen] = React.useState(false)
  const [selectedYear, setSelectedYear] = React.useState(month.getFullYear())

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]

  const currentYear = new Date().getFullYear()

  const handlePrevMonth = () => {
    const newDate = new Date(month)
    newDate.setMonth(newDate.getMonth() - 1)
    onMonthChange(newDate)
  }

  const handleNextMonth = () => {
    const newDate = new Date(month)
    newDate.setMonth(newDate.getMonth() + 1)
    onMonthChange(newDate)
  }

  const handleMonthSelect = (monthIndex: number) => {
    const newDate = new Date(selectedYear, monthIndex, 1)
    onMonthChange(newDate)
    setIsOpen(false)
  }

  const handleYearChange = (year: number) => {
    setSelectedYear(year)
  }

  return (
    <div className="flex items-center justify-between w-full px-2 pb-3">
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={handlePrevMonth}
        type="button"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <Popover
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open)
          if (open) {
            setSelectedYear(month.getFullYear())
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className="h-8 px-3 font-medium hover:bg-gray-100 dark:hover:bg-gray-800"
            type="button"
          >
            {months[month.getMonth()]} {month.getFullYear()}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[320px] p-0" align="center">
          <div className="flex flex-col">
            {/* Year selector at the top */}
            <div className="border-b px-4 py-2">
              <div className="flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleYearChange(selectedYear - 1)}
                  type="button"
                  className="h-8 w-8 p-0"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm font-semibold">{selectedYear}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleYearChange(selectedYear + 1)}
                  type="button"
                  className="h-8 w-8 p-0"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Month grid */}
            <div className="grid grid-cols-3 gap-1 p-3">
              {months.map((monthName, monthIndex) => {
                const isCurrentMonth = monthIndex === new Date().getMonth() && selectedYear === currentYear
                const isSelectedMonth = monthIndex === month.getMonth() && selectedYear === month.getFullYear()

                return (
                  <Button
                    key={monthIndex}
                    variant={isSelectedMonth ? "default" : "ghost"}
                    className={cn(
                      "h-10 text-sm font-normal",
                      isCurrentMonth && !isSelectedMonth && "text-primary font-medium"
                    )}
                    onClick={() => handleMonthSelect(monthIndex)}
                    type="button"
                  >
                    {monthName.slice(0, 3)}
                  </Button>
                )
              })}
            </div>

            {/* Quick year navigation */}
            <div className="border-t px-3 pb-3 pt-2">
              <div className="flex gap-1 justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7 px-2"
                  onClick={() => {
                    const today = new Date()
                    onMonthChange(today)
                    setIsOpen(false)
                  }}
                  type="button"
                >
                  Today
                </Button>
                {[currentYear - 1, currentYear, currentYear + 1].map(year => (
                  <Button
                    key={year}
                    variant={selectedYear === year ? "outline" : "ghost"}
                    size="sm"
                    className="text-xs h-7 px-2"
                    onClick={() => handleYearChange(year)}
                    type="button"
                  >
                    {year}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={handleNextMonth}
        type="button"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  )
}

export function LeaveDateRangePicker({
  date,
  onDateChange,
  placeholder = 'Select date range',
  className,
  disabled = false,
  holidays = [],
  existingLeaves = [],
  presets,
}: LeaveDateRangePickerProps) {
  const [selectedRange, setSelectedRange] = React.useState<DateRange | undefined>(date)
  const [isOpen, setIsOpen] = React.useState(false)
  const [currentMonth, setCurrentMonth] = React.useState(new Date())

  React.useEffect(() => {
    setSelectedRange(date)
  }, [date])

  // Calculate disabled dates (existing leaves)
  const disabledDates = React.useMemo(() => {
    const dates: Date[] = []
    existingLeaves.forEach(leave => {
      const start = new Date(leave.start_date)
      const end = new Date(leave.end_date)
      const days = eachDayOfInterval({ start, end })
      dates.push(...days)
    })
    return dates
  }, [existingLeaves])

  // Get holidays for the current view
  const holidaysInView = React.useMemo(() => {
    const start = startOfMonth(currentMonth)
    const end = endOfMonth(addMonths(currentMonth, 1))
    const viewDays = eachDayOfInterval({ start, end })

    return viewDays.filter(day => {
      const dateStr = format(day, 'yyyy-MM-dd')
      const monthDay = format(day, 'MM-dd')

      return holidays.some(holiday => {
        if (holiday.recurring) {
          return holiday.date.slice(5) === monthDay
        }
        return holiday.date === dateStr
      })
    })
  }, [currentMonth, holidays])

  const handleSelect = (range: DateRange | undefined) => {
    // If clicking on an already selected date, handle deselection
    if (range?.from && !range?.to) {
      const clickedDate = range.from

      // Case 1: We have a complete range selected
      if (selectedRange?.from && selectedRange?.to) {
        // If clicking on the start date, remove it and keep the end date as new start
        if (isSameDay(clickedDate, selectedRange.from)) {
          const newRange = { from: selectedRange.to, to: undefined }
          setSelectedRange(newRange)
          if (onDateChange) {
            onDateChange(newRange)
          }
          return
        }

        // If clicking on the end date, just remove it
        if (isSameDay(clickedDate, selectedRange.to)) {
          const newRange = { from: selectedRange.from, to: undefined }
          setSelectedRange(newRange)
          if (onDateChange) {
            onDateChange(newRange)
          }
          return
        }

        // Clicking on a new date - start a new selection
        setSelectedRange(range)
        if (onDateChange) {
          onDateChange(range)
        }
        return
      }

      // Case 2: We only have a start date selected
      if (selectedRange?.from && !selectedRange?.to) {
        // If clicking the same date, deselect it
        if (isSameDay(clickedDate, selectedRange.from)) {
          setSelectedRange(undefined)
          if (onDateChange) {
            onDateChange(undefined)
          }
          return
        }
      }
    }

    // Default behavior - just update the range
    setSelectedRange(range)
    if (onDateChange) {
      onDateChange(range)
    }
  }

  const handlePresetClick = (preset: () => DateRange) => {
    const range = preset()
    handleSelect(range)
  }

  const formatDateRange = () => {
    if (!selectedRange?.from) {
      return placeholder
    }
    if (!selectedRange.to) {
      return format(selectedRange.from, 'MMM d, yyyy')
    }
    return `${format(selectedRange.from, 'MMM d, yyyy')} - ${format(selectedRange.to, 'MMM d, yyyy')}`
  }

  // Custom modifiers for the calendar
  const modifiers = React.useMemo(() => {
    return {
      weekend: (date: Date) => isWeekend(date),
      holiday: holidaysInView,
      existingLeave: disabledDates,
      unavailable: (date: Date) => {
        return isWeekend(date) ||
               holidaysInView.some(h => isSameDay(h, date)) ||
               disabledDates.some(d => isSameDay(d, date))
      }
    }
  }, [holidaysInView, disabledDates])

  const modifiersStyles = {
    weekend: {
      color: '#9ca3af',
      backgroundColor: '#f9fafb',
    },
    holiday: {
      color: '#dc2626',
      backgroundColor: '#fef2f2',
      fontWeight: '600',
    },
    existingLeave: {
      textDecoration: 'line-through',
      color: '#6b7280',
      backgroundColor: '#f3f4f6',
      cursor: 'not-allowed',
    },
    unavailable: {
      opacity: 0.5,
      cursor: 'not-allowed',
    }
  }

  return (
    <TooltipProvider>
      <div className={cn('grid gap-2', className)}>
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                'justify-start text-left font-normal',
                !selectedRange && 'text-muted-foreground'
              )}
              disabled={disabled}
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {formatDateRange()}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <div className="flex flex-col">
              {/* Header with selected date range display */}
              {selectedRange?.from && (
                <div className="p-3 border-b">
                  <p className="text-sm text-muted-foreground text-center">
                    {format(selectedRange.from, 'MMM d, yyyy')}
                    {selectedRange.to && ` - ${format(selectedRange.to, 'MMM d, yyyy')}`}
                  </p>
                </div>
              )}

              {/* Legend for calendar indicators */}
              <div className="p-3 border-b bg-gray-50 dark:bg-gray-900">
                <p className="text-xs font-medium mb-2">Calendar Legend:</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-gray-100 dark:bg-gray-800 rounded" />
                    <span>Weekend</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-red-50 dark:bg-red-950/30 rounded" />
                    <span>Holiday</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-gray-100 dark:bg-gray-800 rounded relative">
                      <span className="absolute inset-0 flex items-center justify-center text-[8px] line-through">12</span>
                    </div>
                    <span>Existing Leave</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-blue-500 rounded" />
                    <span>Selected</span>
                  </div>
                </div>
              </div>

              <div className="flex">
                {presets && presets.length > 0 && (
                  <div className="flex flex-col gap-1 p-3 border-r">
                    <p className="text-xs font-medium mb-2 text-muted-foreground">Quick select</p>
                    {presets.map((preset, index) => (
                      <Button
                        key={index}
                        variant="ghost"
                        size="sm"
                        className="justify-start text-xs h-7"
                        onClick={() => handlePresetClick(preset.value)}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex flex-col">
                  <CustomCaption month={currentMonth} onMonthChange={setCurrentMonth} />
                  <Calendar
                    mode="range"
                    month={currentMonth}
                    onMonthChange={setCurrentMonth}
                    selected={selectedRange}
                    onSelect={handleSelect}
                    numberOfMonths={1}
                    className="p-3 pt-0 [&_table]:w-full"
                    showOutsideDays={true}
                    fixedWeeks={true}
                    modifiers={modifiers}
                    modifiersStyles={modifiersStyles}
                    classNames={{
                      months: "w-full",
                      month: "w-full space-y-4",
                      nav: "hidden",
                      caption_label: "hidden",
                      month_caption: "hidden",
                      dropdowns: "hidden",
                      table: "w-full border-collapse",
                      weekdays: "flex w-full",
                      weekday: "text-muted-foreground w-9 font-normal text-[0.8rem]",
                      week: "flex w-full mt-2",
                      day: "h-9 w-9 text-center text-sm relative",
                      range_start: "[&>button]:rounded-l-md",
                      range_middle: "[&>button]:rounded-none [&>button]:bg-blue-100 dark:[&>button]:bg-blue-900/30",
                      range_end: "[&>button]:rounded-r-md",
                      selected: "[&>button]:bg-blue-500 [&>button]:text-white [&>button]:hover:bg-blue-600",
                      today: "[&>button]:font-bold [&>button]:border [&>button]:border-blue-400",
                      outside: "[&>button]:text-gray-400 dark:[&>button]:text-gray-600 [&>button]:opacity-50",
                      disabled: "[&>button]:text-gray-300 dark:[&>button]:text-gray-700 [&>button]:opacity-50",
                      hidden: "invisible",
                    }}
                    components={{
                      DayButton: ({ day, modifiers: dayModifiers, ...props }) => {
                        const date = day.date
                        const isHoliday = holidaysInView.some(h => isSameDay(h, date))
                        const isExistingLeave = disabledDates.some(d => isSameDay(d, date))
                        const isWeekendDay = isWeekend(date)

                        // Check if date is in selected range
                        const isSingleSelected = selectedRange?.from && !selectedRange?.to && isSameDay(date, selectedRange.from)
                        const isSelected = (selectedRange?.from && selectedRange?.to &&
                                         date >= selectedRange.from && date <= selectedRange.to) || isSingleSelected
                        const isRangeStart = selectedRange?.from && isSameDay(date, selectedRange.from)
                        const isRangeEnd = selectedRange?.to && isSameDay(date, selectedRange.to)
                        const isRangeMiddle = isSelected && !isRangeStart && !isRangeEnd && !isSingleSelected

                        // Find holiday name if it's a holiday
                        const holidayName = isHoliday ? holidays.find(h => {
                          const dateStr = format(date, 'yyyy-MM-dd')
                          const monthDay = format(date, 'MM-dd')
                          if (h.recurring) {
                            return h.date.slice(5) === monthDay
                          }
                          return h.date === dateStr
                        })?.name : null

                        // Find leave info if it's an existing leave
                        const leaveInfo = isExistingLeave ? existingLeaves.find(leave => {
                          const start = new Date(leave.start_date)
                          const end = new Date(leave.end_date)
                          return date >= start && date <= end
                        }) : null

                        const buttonContent = (
                          <Button
                            {...props}
                            className={cn(
                              "h-9 w-9 p-0 font-normal",
                              // Selection styles
                              isSelected && "bg-blue-500 text-white hover:bg-blue-600",
                              isRangeStart && "rounded-l-md",
                              isRangeEnd && "rounded-r-md",
                              isRangeMiddle && "rounded-none bg-blue-100 dark:bg-blue-900/30 text-blue-900 dark:text-blue-100 hover:bg-blue-200",
                              // Unavailable day styles (only if not selected)
                              !isSelected && isWeekendDay && "bg-gray-100 dark:bg-gray-800 text-gray-500",
                              !isSelected && isHoliday && "bg-red-50 dark:bg-red-950/30 text-red-600 font-semibold",
                              !isSelected && isExistingLeave && "line-through bg-gray-100 dark:bg-gray-800 text-gray-400",
                              props.className
                            )}
                          />
                        )

                        // Wrap with tooltip if there's additional info
                        if (holidayName || leaveInfo) {
                          return (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                {buttonContent}
                              </TooltipTrigger>
                              <TooltipContent>
                                {holidayName && <p className="font-semibold">{holidayName}</p>}
                                {leaveInfo && (
                                  <p>
                                    {leaveInfo.status === 'approved' ? 'Approved' : 'Pending'} {leaveInfo.type} leave
                                  </p>
                                )}
                              </TooltipContent>
                            </Tooltip>
                          )
                        }

                        return buttonContent
                      }
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t p-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedRange(undefined)
                    if (onDateChange) {
                      onDateChange(undefined)
                    }
                  }}
                  disabled={!selectedRange}
                >
                  Clear
                </Button>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setIsOpen(false)}
                    disabled={!selectedRange?.from}
                  >
                    Apply
                  </Button>
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </TooltipProvider>
  )
}