/**
 * @jest-environment node
 */
import {
  calculateWorkingDays,
  getBlockedDates,
  isWorkingDay,
  getNextWorkingDay,
  getPreviousWorkingDay,
  validateLeaveDates,
  calculateActualNewWorkingDays
} from '../../../src/lib/utils/working-days'

describe('Working Days Utilities', () => {
  describe('calculateWorkingDays', () => {
    test('should calculate 5 working days for Monday to Friday', () => {
      const startDate = new Date('2024-01-01') // Monday
      const endDate = new Date('2024-01-05') // Friday
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(5)
    })

    test('should exclude weekends from calculation', () => {
      const startDate = new Date('2024-01-01') // Monday
      const endDate = new Date('2024-01-07') // Sunday
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(5) // Only Mon-Fri
    })

    test('should exclude holidays from calculation', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-01-05')
      const holidays = [
        { date: '2024-01-03', name: 'Mid-week Holiday' }
      ]
      const result = calculateWorkingDays(startDate, endDate, holidays)
      expect(result).toBe(4) // 5 days minus 1 holiday
    })

    test('should handle recurring holidays', () => {
      const startDate = new Date('2024-12-23') // Monday
      const endDate = new Date('2024-12-27') // Friday
      const holidays = [
        { date: '2024-12-25', name: 'Christmas', recurring: true }
      ]
      const result = calculateWorkingDays(startDate, endDate, holidays)
      expect(result).toBe(4) // 5 days minus Christmas
    })

    test('should return 0 for weekend-only period', () => {
      const startDate = new Date('2024-01-06') // Saturday
      const endDate = new Date('2024-01-07') // Sunday
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(0)
    })

    test('should handle single day correctly', () => {
      const date = new Date('2024-01-03') // Wednesday
      const result = calculateWorkingDays(date, date)
      expect(result).toBe(1)
    })

    test('should handle month boundaries', () => {
      const startDate = new Date('2024-01-30') // Tuesday
      const endDate = new Date('2024-02-02') // Friday
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(4) // Tue, Wed, Thu, Fri
    })

    test('should handle year boundaries', () => {
      const startDate = new Date('2023-12-29') // Friday
      const endDate = new Date('2024-01-02') // Tuesday
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(3) // Fri, Mon, Tue (skip weekend)
    })
  })

  describe('getBlockedDates', () => {
    test('should return weekends as blocked dates', () => {
      const startDate = new Date('2024-01-01') // Monday
      const endDate = new Date('2024-01-07') // Sunday
      const blocked = getBlockedDates(startDate, endDate)
      expect(blocked).toHaveLength(2) // Saturday and Sunday
      expect(blocked[0].getDay()).toBe(6) // Saturday
      expect(blocked[1].getDay()).toBe(0) // Sunday
    })

    test('should include holidays in blocked dates', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-01-07')
      const holidays = [
        { date: '2024-01-03', name: 'Mid-week Holiday' }
      ]
      const blocked = getBlockedDates(startDate, endDate, holidays)
      expect(blocked).toHaveLength(3) // 2 weekend days + 1 holiday
    })

    test('should handle recurring holidays', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2025-01-01')
      const holidays = [
        { date: '2024-01-01', name: 'New Year', recurring: true }
      ]
      const blocked = getBlockedDates(startDate, endDate, holidays)
      const newYearsBlocked = blocked.filter(d =>
        d.getMonth() === 0 && d.getDate() === 1
      )
      expect(newYearsBlocked.length).toBeGreaterThan(0)
    })
  })

  describe('isWorkingDay', () => {
    test('should return true for weekdays', () => {
      const monday = new Date('2024-01-01')
      const tuesday = new Date('2024-01-02')
      const wednesday = new Date('2024-01-03')
      const thursday = new Date('2024-01-04')
      const friday = new Date('2024-01-05')

      expect(isWorkingDay(monday)).toBe(true)
      expect(isWorkingDay(tuesday)).toBe(true)
      expect(isWorkingDay(wednesday)).toBe(true)
      expect(isWorkingDay(thursday)).toBe(true)
      expect(isWorkingDay(friday)).toBe(true)
    })

    test('should return false for weekends', () => {
      const saturday = new Date('2024-01-06')
      const sunday = new Date('2024-01-07')

      expect(isWorkingDay(saturday)).toBe(false)
      expect(isWorkingDay(sunday)).toBe(false)
    })

    test('should return false for holidays', () => {
      const date = new Date('2024-01-01')
      const holidays = [
        { date: '2024-01-01', name: 'New Year' }
      ]
      expect(isWorkingDay(date, holidays)).toBe(false)
    })

    test('should handle recurring holidays correctly', () => {
      const christmas2024 = new Date('2024-12-25')
      const christmas2025 = new Date('2025-12-25')
      const holidays = [
        { date: '2024-12-25', name: 'Christmas', recurring: true }
      ]

      expect(isWorkingDay(christmas2024, holidays)).toBe(false)
      expect(isWorkingDay(christmas2025, holidays)).toBe(false)
    })
  })

  describe('getNextWorkingDay', () => {
    test('should return next weekday when current is weekday', () => {
      const monday = new Date('2024-01-01')
      const nextDay = getNextWorkingDay(monday)
      expect(nextDay.getDay()).toBe(2) // Tuesday
      expect(nextDay.getDate()).toBe(2)
    })

    test('should skip weekend to get Monday', () => {
      const friday = new Date('2024-01-05')
      const nextDay = getNextWorkingDay(friday)
      expect(nextDay.getDay()).toBe(1) // Monday
      expect(nextDay.getDate()).toBe(8)
    })

    test('should skip holidays', () => {
      const date = new Date('2023-12-31') // Sunday
      const holidays = [
        { date: '2024-01-01', name: 'New Year' } // Monday
      ]
      const nextDay = getNextWorkingDay(date, holidays)
      expect(nextDay.getDate()).toBe(2) // Tuesday Jan 2
    })

    test('should handle multiple consecutive non-working days', () => {
      const thursday = new Date('2024-12-24') // Tuesday (Christmas Eve)
      const holidays = [
        { date: '2024-12-25', name: 'Christmas' }, // Wednesday
        { date: '2024-12-26', name: 'Boxing Day' } // Thursday
      ]
      const nextDay = getNextWorkingDay(thursday, holidays)
      expect(nextDay.getDate()).toBe(27) // Friday
    })
  })

  describe('getPreviousWorkingDay', () => {
    test('should return previous weekday when current is weekday', () => {
      const tuesday = new Date('2024-01-02')
      const prevDay = getPreviousWorkingDay(tuesday)
      expect(prevDay.getDay()).toBe(1) // Monday
      expect(prevDay.getDate()).toBe(1)
    })

    test('should skip weekend to get Friday', () => {
      const monday = new Date('2024-01-08')
      const prevDay = getPreviousWorkingDay(monday)
      expect(prevDay.getDay()).toBe(5) // Friday
      expect(prevDay.getDate()).toBe(5)
    })

    test('should skip holidays', () => {
      const date = new Date('2024-01-02') // Tuesday
      const holidays = [
        { date: '2024-01-01', name: 'New Year' } // Monday
      ]
      const prevDay = getPreviousWorkingDay(date, holidays)
      expect(prevDay.getDate()).toBe(29) // Previous Friday (Dec 29, 2023)
      expect(prevDay.getDay()).toBe(5)
    })
  })

  describe('validateLeaveDates', () => {
    test('should validate correct working day range', () => {
      const startDate = new Date('2024-01-01') // Monday
      const endDate = new Date('2024-01-05') // Friday
      const result = validateLeaveDates(startDate, endDate)
      expect(result.valid).toBe(true)
      expect(result.message).toBeUndefined()
    })

    test('should reject start date on weekend', () => {
      const startDate = new Date('2024-01-06') // Saturday
      const endDate = new Date('2024-01-08') // Monday
      const result = validateLeaveDates(startDate, endDate)
      expect(result.valid).toBe(false)
      expect(result.message).toContain('Start date must be a working day')
    })

    test('should reject end date on weekend', () => {
      const startDate = new Date('2024-01-05') // Friday
      const endDate = new Date('2024-01-07') // Sunday
      const result = validateLeaveDates(startDate, endDate)
      expect(result.valid).toBe(false)
      expect(result.message).toContain('End date must be a working day')
    })

    test('should reject start date on holiday', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-01-05')
      const holidays = [{ date: '2024-01-01', name: 'New Year' }]
      const result = validateLeaveDates(startDate, endDate, holidays)
      expect(result.valid).toBe(false)
      expect(result.message).toContain('Start date must be a working day')
    })

    test('should reject end date before start date', () => {
      const startDate = new Date('2024-01-05')
      const endDate = new Date('2024-01-01')
      const result = validateLeaveDates(startDate, endDate)
      expect(result.valid).toBe(false)
      expect(result.message).toContain('End date cannot be before start date')
    })

    test('should reject period with no working days', () => {
      const startDate = new Date('2024-01-06') // Saturday
      const endDate = new Date('2024-01-07') // Sunday
      // This will pass the first checks if we modify them, but should fail on working days check
      const result = validateLeaveDates(startDate, endDate)
      expect(result.valid).toBe(false)
    })
  })

  describe('calculateActualNewWorkingDays', () => {
    test('should calculate new days with no existing leave', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-01-05')
      const result = calculateActualNewWorkingDays(startDate, endDate, [])

      expect(result.totalWorkingDays).toBe(5)
      expect(result.newWorkingDays).toBe(5)
      expect(result.overlappingDays).toBe(0)
      expect(result.skippedDays).toHaveLength(0)
    })

    test('should detect and skip overlapping approved leave', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-01-10')
      const existingLeaves = [
        {
          start_date: '2024-01-03',
          end_date: '2024-01-05',
          status: 'approved'
        }
      ]
      const result = calculateActualNewWorkingDays(startDate, endDate, existingLeaves)

      // Mon-Wed (1-3) are working days: 3 days overlap, so only 5 new days
      expect(result.newWorkingDays).toBe(5) // Mon, Tue, Mon-Wed of second week
      expect(result.overlappingDays).toBe(3) // Wed, Thu, Fri
      expect(result.skippedDays).toHaveLength(3)
    })

    test('should ignore pending/rejected leave requests', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-01-05')
      const existingLeaves = [
        {
          start_date: '2024-01-03',
          end_date: '2024-01-05',
          status: 'pending'
        },
        {
          start_date: '2024-01-02',
          end_date: '2024-01-02',
          status: 'rejected'
        }
      ]
      const result = calculateActualNewWorkingDays(startDate, endDate, existingLeaves)

      expect(result.totalWorkingDays).toBe(5)
      expect(result.newWorkingDays).toBe(5)
      expect(result.overlappingDays).toBe(0)
    })

    test('should handle partial overlaps correctly', () => {
      const startDate = new Date('2024-01-08') // Monday
      const endDate = new Date('2024-01-12') // Friday
      const existingLeaves = [
        {
          start_date: '2024-01-05', // Previous Friday
          end_date: '2024-01-09', // Tuesday
          status: 'approved'
        }
      ]
      const result = calculateActualNewWorkingDays(startDate, endDate, existingLeaves)

      // Mon and Tue are already approved, so only Wed-Fri are new
      expect(result.newWorkingDays).toBe(3)
      expect(result.overlappingDays).toBe(2)
    })

    test('should skip weekends in overlap calculation', () => {
      const startDate = new Date('2024-01-05') // Friday
      const endDate = new Date('2024-01-08') // Monday
      const existingLeaves = [
        {
          start_date: '2024-01-06', // Saturday
          end_date: '2024-01-07', // Sunday
          status: 'approved'
        }
      ]
      const result = calculateActualNewWorkingDays(startDate, endDate, existingLeaves)

      // Only Friday and Monday are working days, weekend doesn't count
      expect(result.totalWorkingDays).toBe(2)
      expect(result.newWorkingDays).toBe(2)
      expect(result.overlappingDays).toBe(0) // Weekends don't count as overlapping
    })

    test('should handle holidays in calculations', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-01-05')
      const holidays = [
        { date: '2024-01-01', name: 'New Year' }
      ]
      const result = calculateActualNewWorkingDays(startDate, endDate, [], holidays)

      // New Year is a holiday, so only 4 working days
      expect(result.totalWorkingDays).toBe(4)
      expect(result.newWorkingDays).toBe(4)
    })

    test('should handle complete overlap', () => {
      const startDate = new Date('2024-01-01')
      const endDate = new Date('2024-01-05')
      const existingLeaves = [
        {
          start_date: '2024-01-01',
          end_date: '2024-01-05',
          status: 'approved'
        }
      ]
      const result = calculateActualNewWorkingDays(startDate, endDate, existingLeaves)

      expect(result.totalWorkingDays).toBe(0)
      expect(result.newWorkingDays).toBe(0)
      expect(result.overlappingDays).toBe(5)
      expect(result.skippedDays).toHaveLength(5)
    })
  })
})