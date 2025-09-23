import { eachDayOfInterval, isWeekend, format } from 'date-fns'

export interface Holiday {
  date: string // Format: 'yyyy-MM-dd'
  name: string
  recurring?: boolean // If true, applies every year
}

/**
 * Calculate the number of working days between two dates
 * Excludes weekends and holidays
 */
export function calculateWorkingDays(
  startDate: Date,
  endDate: Date,
  holidays: Holiday[] = []
): number {
  // Get all days in the interval
  const days = eachDayOfInterval({ start: startDate, end: endDate })

  // Create a set of holiday dates for faster lookup
  const holidayDates = new Set(
    holidays.map(holiday => {
      if (holiday.recurring) {
        // For recurring holidays, check if the day/month matches any day in our range
        return holiday.date
      }
      return holiday.date
    })
  )

  // Filter out weekends and holidays
  const workingDays = days.filter(day => {
    // Skip weekends
    if (isWeekend(day)) {
      return false
    }

    // Check if it's a holiday
    const dateStr = format(day, 'yyyy-MM-dd')
    const monthDay = format(day, 'MM-dd')

    // Check exact date match
    if (holidayDates.has(dateStr)) {
      return false
    }

    // Check recurring holidays (match month and day only)
    for (const holiday of holidays) {
      if (holiday.recurring) {
        const holidayMonthDay = holiday.date.slice(5) // Get MM-dd part
        if (monthDay === holidayMonthDay) {
          return false
        }
      }
    }

    return true
  })

  return workingDays.length
}

/**
 * Get all dates that should be blocked (weekends and holidays)
 */
export function getBlockedDates(
  startDate: Date,
  endDate: Date,
  holidays: Holiday[] = []
): Date[] {
  const days = eachDayOfInterval({ start: startDate, end: endDate })

  return days.filter(day => {
    // Block weekends
    if (isWeekend(day)) {
      return true
    }

    // Block holidays
    const dateStr = format(day, 'yyyy-MM-dd')
    const monthDay = format(day, 'MM-dd')

    for (const holiday of holidays) {
      if (holiday.recurring) {
        const holidayMonthDay = holiday.date.slice(5)
        if (monthDay === holidayMonthDay) {
          return true
        }
      } else if (holiday.date === dateStr) {
        return true
      }
    }

    return false
  })
}

/**
 * Check if a specific date is a working day
 */
export function isWorkingDay(date: Date, holidays: Holiday[] = []): boolean {
  // Check if it's a weekend
  if (isWeekend(date)) {
    return false
  }

  // Check if it's a holiday
  const dateStr = format(date, 'yyyy-MM-dd')
  const monthDay = format(date, 'MM-dd')

  for (const holiday of holidays) {
    if (holiday.recurring) {
      const holidayMonthDay = holiday.date.slice(5)
      if (monthDay === holidayMonthDay) {
        return false
      }
    } else if (holiday.date === dateStr) {
      return false
    }
  }

  return true
}

/**
 * Get the next working day from a given date
 */
export function getNextWorkingDay(date: Date, holidays: Holiday[] = []): Date {
  let nextDay = new Date(date)
  nextDay.setDate(nextDay.getDate() + 1)

  while (!isWorkingDay(nextDay, holidays)) {
    nextDay.setDate(nextDay.getDate() + 1)
  }

  return nextDay
}

/**
 * Get the previous working day from a given date
 */
export function getPreviousWorkingDay(date: Date, holidays: Holiday[] = []): Date {
  let prevDay = new Date(date)
  prevDay.setDate(prevDay.getDate() - 1)

  while (!isWorkingDay(prevDay, holidays)) {
    prevDay.setDate(prevDay.getDate() - 1)
  }

  return prevDay
}

// Example holidays (can be fetched from database)
export const DEFAULT_HOLIDAYS: Holiday[] = [
  // You can add default holidays here
  // { date: '2024-01-01', name: 'New Year\'s Day', recurring: true },
  // { date: '2024-12-25', name: 'Christmas Day', recurring: true },
  // { date: '2024-12-26', name: 'Boxing Day', recurring: true },
]

/**
 * Validate if leave request dates are valid
 * (start and end dates should be working days)
 */
export function validateLeaveDates(
  startDate: Date,
  endDate: Date,
  holidays: Holiday[] = []
): { valid: boolean; message?: string } {
  if (!isWorkingDay(startDate, holidays)) {
    return {
      valid: false,
      message: 'Start date must be a working day (not a weekend or holiday)'
    }
  }

  if (!isWorkingDay(endDate, holidays)) {
    return {
      valid: false,
      message: 'End date must be a working day (not a weekend or holiday)'
    }
  }

  if (endDate < startDate) {
    return {
      valid: false,
      message: 'End date cannot be before start date'
    }
  }

  const workingDays = calculateWorkingDays(startDate, endDate, holidays)
  if (workingDays === 0) {
    return {
      valid: false,
      message: 'There are no working days in the selected period'
    }
  }

  return { valid: true }
}

/**
 * Calculate actual new working days for a leave request
 * When a date range spans existing approved leave, those days are automatically skipped
 * Example: Requesting 18th-30th with 19th-28th already approved = only 18th, 29th, 30th counted
 */
export function calculateActualNewWorkingDays(
  startDate: Date,
  endDate: Date,
  existingLeaves: Array<{ start_date: string; end_date: string; status: string }> = [],
  holidays: Holiday[] = []
): { totalWorkingDays: number; newWorkingDays: number; overlappingDays: number; skippedDays: string[] } {
  // Get all days in the requested interval
  const requestedDays = eachDayOfInterval({ start: startDate, end: endDate })

  // Build a set of existing approved leave days that fall within our requested range
  const existingLeaveDays = new Set<string>()
  const skippedDaysDetail: string[] = []

  existingLeaves
    .filter(leave => leave.status === 'approved')
    .forEach(leave => {
      const leaveStart = new Date(leave.start_date)
      const leaveEnd = new Date(leave.end_date)

      // Check if this leave overlaps with our requested period
      if (leaveEnd >= startDate && leaveStart <= endDate) {
        const days = eachDayOfInterval({
          start: leaveStart > startDate ? leaveStart : startDate,
          end: leaveEnd < endDate ? leaveEnd : endDate
        })

        days.forEach(day => {
          // Only count working days as overlapping
          if (!isWeekend(day) && isWorkingDay(day, holidays)) {
            const dayStr = format(day, 'yyyy-MM-dd')
            existingLeaveDays.add(dayStr)
          }
        })
      }
    })

  let totalWorkingDays = 0
  let newWorkingDays = 0
  let overlappingDays = 0

  requestedDays.forEach(day => {
    // Skip weekends and holidays
    if (isWeekend(day) || !isWorkingDay(day, holidays)) {
      return
    }

    const dayStr = format(day, 'yyyy-MM-dd')

    // Check if this day is already covered by approved leave
    if (existingLeaveDays.has(dayStr)) {
      overlappingDays++
      skippedDaysDetail.push(dayStr)
      // This day is automatically skipped - not counted in the new request
    } else {
      // This is an actual new working day that needs to be requested
      newWorkingDays++
      totalWorkingDays++
    }
  })

  return {
    totalWorkingDays: newWorkingDays, // Only count NEW working days
    newWorkingDays,
    overlappingDays,
    skippedDays: skippedDaysDetail
  }
}

/**
 * Check if a date range spans multiple years
 */
export function isMultiYearRequest(startDate: Date, endDate: Date): boolean {
  return startDate.getFullYear() !== endDate.getFullYear()
}

/**
 * Split a cross-year date range into separate year ranges for Option 1 (Split Requests)
 */
export function splitCrossYearRequest(
  startDate: Date,
  endDate: Date,
  existingLeaves: Array<{ start_date: string; end_date: string; status: string }> = [],
  holidays: Holiday[] = []
): {
  isMultiYear: boolean
  requests: Array<{
    year: number
    startDate: Date
    endDate: Date
    workingDays: number
    newWorkingDays: number
    overlappingDays: number
  }>
} {
  const isMultiYear = isMultiYearRequest(startDate, endDate)

  if (!isMultiYear) {
    // Single year request
    const actualDaysCalc = calculateActualNewWorkingDays(startDate, endDate, existingLeaves, holidays)
    return {
      isMultiYear: false,
      requests: [{
        year: startDate.getFullYear(),
        startDate,
        endDate,
        workingDays: actualDaysCalc.totalWorkingDays,
        newWorkingDays: actualDaysCalc.newWorkingDays,
        overlappingDays: actualDaysCalc.overlappingDays
      }]
    }
  }

  // Multi-year request - split at year boundary
  const requests: Array<{
    year: number
    startDate: Date
    endDate: Date
    workingDays: number
    newWorkingDays: number
    overlappingDays: number
  }> = []

  const startYear = startDate.getFullYear()
  const endYear = endDate.getFullYear()

  for (let year = startYear; year <= endYear; year++) {
    // For current year: from start date to Dec 31
    // For next year: from Jan 1 to end date
    const yearStartDate = year === startYear ? startDate : new Date(year, 0, 1)
    const yearEndDate = year === endYear ? endDate : new Date(year, 11, 31)

    // Calculate working days for this year segment
    const actualDaysCalc = calculateActualNewWorkingDays(yearStartDate, yearEndDate, existingLeaves, holidays)

    // Only add if there are working days in this year
    if (actualDaysCalc.totalWorkingDays > 0 || actualDaysCalc.newWorkingDays > 0) {
      requests.push({
        year,
        startDate: yearStartDate,
        endDate: yearEndDate,
        workingDays: actualDaysCalc.totalWorkingDays,
        newWorkingDays: actualDaysCalc.newWorkingDays,
        overlappingDays: actualDaysCalc.overlappingDays
      })
    }
  }

  return {
    isMultiYear: true,
    requests
  }
}