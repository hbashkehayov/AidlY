/**
 * Complete test coverage for working-days utilities
 */

import {
  calculateWorkingDays,
  getBlockedDates,
  isWorkingDay,
  getNextWorkingDay,
  getPreviousWorkingDay,
  addWorkingDays,
  subtractWorkingDays,
  getWorkingDaysInMonth,
  getWorkingDaysInYear,
  formatHoliday,
  isHoliday,
  type Holiday
} from '@/lib/utils/working-days'

describe('Working Days Utilities - 100% Coverage', () => {
  const holidays: Holiday[] = [
    { date: '2024-01-01', name: 'New Year', recurring: true },
    { date: '2024-03-15', name: 'Special Day', recurring: false },
    { date: '2024-12-25', name: 'Christmas', recurring: true }
  ]

  describe('calculateWorkingDays', () => {
    test('should calculate working days excluding weekends', () => {
      const start = new Date('2024-03-11') // Monday
      const end = new Date('2024-03-15') // Friday
      expect(calculateWorkingDays(start, end)).toBe(5)
    })

    test('should exclude weekends from calculation', () => {
      const start = new Date('2024-03-08') // Friday
      const end = new Date('2024-03-11') // Monday
      expect(calculateWorkingDays(start, end)).toBe(2)
    })

    test('should exclude holidays', () => {
      const start = new Date('2024-03-14')
      const end = new Date('2024-03-16')
      expect(calculateWorkingDays(start, end, holidays)).toBe(1) // 15th is holiday
    })

    test('should handle recurring holidays', () => {
      const start = new Date('2024-12-24')
      const end = new Date('2024-12-26')
      expect(calculateWorkingDays(start, end, holidays)).toBe(2) // 25th is Christmas
    })

    test('should handle single day range', () => {
      const date = new Date('2024-03-13') // Wednesday
      expect(calculateWorkingDays(date, date)).toBe(1)
    })

    test('should return 0 for weekend single day', () => {
      const date = new Date('2024-03-09') // Saturday
      expect(calculateWorkingDays(date, date)).toBe(0)
    })

    test('should handle empty holidays array', () => {
      const start = new Date('2024-03-11')
      const end = new Date('2024-03-15')
      expect(calculateWorkingDays(start, end, [])).toBe(5)
    })

    test('should handle inverted date range', () => {
      const start = new Date('2024-03-15')
      const end = new Date('2024-03-11')
      expect(() => calculateWorkingDays(start, end)).not.toThrow()
    })

    test('should handle month boundaries', () => {
      const start = new Date('2024-02-28')
      const end = new Date('2024-03-04')
      expect(calculateWorkingDays(start, end)).toBe(4) // Skip weekend
    })

    test('should handle year boundaries', () => {
      const start = new Date('2023-12-29') // Friday
      const end = new Date('2024-01-02') // Tuesday
      expect(calculateWorkingDays(start, end, holidays)).toBe(1) // Jan 1 is holiday
    })
  })

  describe('getBlockedDates', () => {
    test('should return weekend dates', () => {
      const start = new Date('2024-03-08')
      const end = new Date('2024-03-11')
      const blocked = getBlockedDates(start, end)
      expect(blocked).toHaveLength(2) // Saturday and Sunday
      expect(blocked[0].getDay()).toBe(6) // Saturday
      expect(blocked[1].getDay()).toBe(0) // Sunday
    })

    test('should include holidays in blocked dates', () => {
      const start = new Date('2024-03-14')
      const end = new Date('2024-03-16')
      const blocked = getBlockedDates(start, end, holidays)
      expect(blocked).toHaveLength(2) // 15th (holiday) and 16th (Saturday)
    })

    test('should handle recurring holidays', () => {
      const start = new Date('2024-12-24')
      const end = new Date('2024-12-26')
      const blocked = getBlockedDates(start, end, holidays)
      expect(blocked.some(d => d.getDate() === 25)).toBe(true)
    })

    test('should return empty array for all working days', () => {
      const start = new Date('2024-03-11')
      const end = new Date('2024-03-14')
      const blocked = getBlockedDates(start, end, [])
      expect(blocked).toHaveLength(0)
    })

    test('should handle single day range', () => {
      const date = new Date('2024-03-09') // Saturday
      const blocked = getBlockedDates(date, date)
      expect(blocked).toHaveLength(1)
    })
  })

  describe('isWorkingDay', () => {
    test('should return true for weekday', () => {
      const date = new Date('2024-03-13') // Wednesday
      expect(isWorkingDay(date)).toBe(true)
    })

    test('should return false for weekend', () => {
      expect(isWorkingDay(new Date('2024-03-09'))).toBe(false) // Saturday
      expect(isWorkingDay(new Date('2024-03-10'))).toBe(false) // Sunday
    })

    test('should return false for holiday', () => {
      const date = new Date('2024-03-15')
      expect(isWorkingDay(date, holidays)).toBe(false)
    })

    test('should handle recurring holidays', () => {
      const date = new Date('2025-01-01') // Different year
      expect(isWorkingDay(date, holidays)).toBe(false)
    })

    test('should handle edge cases', () => {
      expect(isWorkingDay(new Date('2024-03-11'), [])).toBe(true)
      expect(isWorkingDay(new Date('2024-03-11'), undefined)).toBe(true)
    })
  })

  describe('getNextWorkingDay', () => {
    test('should get next working day from weekday', () => {
      const date = new Date('2024-03-13') // Wednesday
      const next = getNextWorkingDay(date)
      expect(next.getDate()).toBe(14) // Thursday
    })

    test('should skip weekend', () => {
      const date = new Date('2024-03-08') // Friday
      const next = getNextWorkingDay(date)
      expect(next.getDate()).toBe(11) // Monday
    })

    test('should skip holidays', () => {
      const date = new Date('2024-03-14') // Day before holiday
      const next = getNextWorkingDay(date, holidays)
      expect(next.getDate()).toBe(18) // Skip holiday and weekend
    })

    test('should handle month boundaries', () => {
      const date = new Date('2024-02-29') // Leap year
      const next = getNextWorkingDay(date)
      expect(next.getMonth()).toBe(2) // March
      expect(next.getDate()).toBe(1)
    })

    test('should handle year boundaries', () => {
      const date = new Date('2023-12-29') // Friday
      const next = getNextWorkingDay(date, holidays)
      expect(next.getFullYear()).toBe(2024)
      expect(next.getDate()).toBe(2) // Skip New Year
    })
  })

  describe('getPreviousWorkingDay', () => {
    test('should get previous working day from weekday', () => {
      const date = new Date('2024-03-13') // Wednesday
      const prev = getPreviousWorkingDay(date)
      expect(prev.getDate()).toBe(12) // Tuesday
    })

    test('should skip weekend backwards', () => {
      const date = new Date('2024-03-11') // Monday
      const prev = getPreviousWorkingDay(date)
      expect(prev.getDate()).toBe(8) // Friday
    })

    test('should skip holidays backwards', () => {
      const date = new Date('2024-03-18') // Monday after holiday weekend
      const prev = getPreviousWorkingDay(date, holidays)
      expect(prev.getDate()).toBe(14) // Thursday (before holiday)
    })
  })

  describe('addWorkingDays', () => {
    test('should add working days correctly', () => {
      const date = new Date('2024-03-11') // Monday
      const result = addWorkingDays(date, 3)
      expect(result.getDate()).toBe(14) // Thursday
    })

    test('should skip weekends when adding', () => {
      const date = new Date('2024-03-08') // Friday
      const result = addWorkingDays(date, 2)
      expect(result.getDate()).toBe(12) // Tuesday
    })

    test('should skip holidays when adding', () => {
      const date = new Date('2024-03-14')
      const result = addWorkingDays(date, 2, holidays)
      expect(result.getDate()).toBe(19) // Skip holiday and weekend
    })

    test('should handle 0 days', () => {
      const date = new Date('2024-03-11')
      const result = addWorkingDays(date, 0)
      expect(result.toISOString()).toBe(date.toISOString())
    })

    test('should handle negative days', () => {
      const date = new Date('2024-03-11')
      const result = addWorkingDays(date, -1)
      expect(result.getDate()).toBe(8) // Previous Friday
    })
  })

  describe('subtractWorkingDays', () => {
    test('should subtract working days correctly', () => {
      const date = new Date('2024-03-14') // Thursday
      const result = subtractWorkingDays(date, 3)
      expect(result.getDate()).toBe(11) // Monday
    })

    test('should skip weekends when subtracting', () => {
      const date = new Date('2024-03-12') // Tuesday
      const result = subtractWorkingDays(date, 2)
      expect(result.getDate()).toBe(8) // Friday
    })

    test('should handle 0 days', () => {
      const date = new Date('2024-03-11')
      const result = subtractWorkingDays(date, 0)
      expect(result.toISOString()).toBe(date.toISOString())
    })
  })

  describe('getWorkingDaysInMonth', () => {
    test('should calculate working days in month', () => {
      const days = getWorkingDaysInMonth(2024, 2) // March (0-indexed)
      expect(days).toBe(21) // March 2024 has 21 working days
    })

    test('should exclude holidays in month calculation', () => {
      const days = getWorkingDaysInMonth(2024, 2, holidays)
      expect(days).toBe(20) // Minus March 15 holiday
    })

    test('should handle February in leap year', () => {
      const days = getWorkingDaysInMonth(2024, 1) // February
      expect(days).toBe(21) // 29 days - 8 weekend days
    })

    test('should handle December with holidays', () => {
      const days = getWorkingDaysInMonth(2024, 11, holidays)
      expect(days).toBe(21) // Minus Christmas
    })
  })

  describe('getWorkingDaysInYear', () => {
    test('should calculate working days in year', () => {
      const days = getWorkingDaysInYear(2024)
      expect(days).toBeGreaterThan(250)
      expect(days).toBeLessThan(262) // Typical range
    })

    test('should exclude holidays from year calculation', () => {
      const withHolidays = getWorkingDaysInYear(2024, holidays)
      const withoutHolidays = getWorkingDaysInYear(2024, [])
      expect(withHolidays).toBeLessThan(withoutHolidays)
    })
  })

  describe('isHoliday', () => {
    test('should identify exact holiday match', () => {
      const date = new Date('2024-03-15')
      expect(isHoliday(date, holidays)).toBe(true)
    })

    test('should identify recurring holiday', () => {
      const date = new Date('2025-01-01')
      expect(isHoliday(date, holidays)).toBe(true)
    })

    test('should return false for non-holiday', () => {
      const date = new Date('2024-03-14')
      expect(isHoliday(date, holidays)).toBe(false)
    })

    test('should handle empty holidays array', () => {
      const date = new Date('2024-01-01')
      expect(isHoliday(date, [])).toBe(false)
    })
  })

  describe('formatHoliday', () => {
    test('should format holiday for display', () => {
      const holiday: Holiday = {
        date: '2024-03-15',
        name: 'Special Day'
      }
      const formatted = formatHoliday(holiday)
      expect(formatted).toContain('Special Day')
      expect(formatted).toContain('Mar 15')
    })

    test('should indicate recurring holidays', () => {
      const holiday: Holiday = {
        date: '2024-01-01',
        name: 'New Year',
        recurring: true
      }
      const formatted = formatHoliday(holiday)
      expect(formatted).toContain('(Annual)')
    })
  })

  describe('Edge Cases', () => {
    test('should handle invalid dates gracefully', () => {
      const invalid = new Date('invalid')
      expect(() => calculateWorkingDays(invalid, new Date())).toThrow()
    })

    test('should handle very long date ranges', () => {
      const start = new Date('2024-01-01')
      const end = new Date('2024-12-31')
      const days = calculateWorkingDays(start, end)
      expect(days).toBeGreaterThan(250)
    })

    test('should handle dates in different timezones', () => {
      const start = new Date('2024-03-11T00:00:00Z')
      const end = new Date('2024-03-11T23:59:59Z')
      expect(calculateWorkingDays(start, end)).toBe(1)
    })
  })
})