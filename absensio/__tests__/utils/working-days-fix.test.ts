import { calculateWorkingDays, isWorkingDay, getWorkingDaysInRange } from '@/lib/utils/working-days'

describe('Working Days Calculation Fixes', () => {
  describe('calculateWorkingDays', () => {
    test('should correctly calculate working days excluding weekends', () => {
      // Tuesday to Monday (avoiding New Year holiday)
      const startDate = new Date('2024-01-02') // Tuesday
      const endDate = new Date('2024-01-08')   // Monday next week
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(5) // Tue, Wed, Thu, Fri, Mon (skipping weekend)
    })

    test('should exclude weekends from calculation', () => {
      // Tuesday to Sunday (should be 5 working days, excluding Saturday and Sunday)
      const startDate = new Date('2024-01-02') // Tuesday  
      const endDate = new Date('2024-01-07')   // Sunday
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(4) // Tue, Wed, Thu, Fri (no weekend days)
    })

    test('should exclude Bulgarian holidays', () => {
      // New Year is a holiday in Bulgaria (January 1st)
      const startDate = new Date('2024-01-01') // Monday, New Year
      const endDate = new Date('2024-01-03')   // Wednesday  
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(2) // January 2nd and 3rd only (1st is holiday)
    })

    test('should handle single day leave correctly', () => {
      // Single working day
      const date = new Date('2024-01-02') // Tuesday
      const result = calculateWorkingDays(date, date)
      expect(result).toBe(1)
    })

    test('should handle weekend single day (should be 0)', () => {
      // Single weekend day
      const date = new Date('2024-01-06') // Saturday
      const result = calculateWorkingDays(date, date)
      expect(result).toBe(0)
    })

    test('should handle leave period spanning a weekend', () => {
      // Friday to Monday (should be 2 working days: Friday and Monday)
      const startDate = new Date('2024-01-05') // Friday
      const endDate = new Date('2024-01-08')   // Monday
      const result = calculateWorkingDays(startDate, endDate)
      expect(result).toBe(2) // Friday and Monday only
    })
  })

  describe('isWorkingDay', () => {
    test('should identify weekdays as working days', () => {
      const monday = new Date('2024-01-01')
      const tuesday = new Date('2024-01-02')
      const friday = new Date('2024-01-05')
      
      expect(isWorkingDay(monday)).toBe(false) // New Year holiday
      expect(isWorkingDay(tuesday)).toBe(true)
      expect(isWorkingDay(friday)).toBe(true)
    })

    test('should identify weekends as non-working days', () => {
      const saturday = new Date('2024-01-06')
      const sunday = new Date('2024-01-07')
      
      expect(isWorkingDay(saturday)).toBe(false)
      expect(isWorkingDay(sunday)).toBe(false)
    })
  })

  describe('getWorkingDaysInRange', () => {
    test('should return array of working days only', () => {
      // Monday to Sunday
      const startDate = new Date('2024-01-08') // Monday (no holiday)
      const endDate = new Date('2024-01-14')   // Sunday
      
      const workingDays = getWorkingDaysInRange(startDate, endDate)
      expect(workingDays).toHaveLength(5) // Mon, Tue, Wed, Thu, Fri
      
      // Check that all returned days are actually working days
      workingDays.forEach(day => {
        expect(isWorkingDay(day)).toBe(true)
      })
    })

    test('should exclude weekends from range', () => {
      const startDate = new Date('2024-01-08') // Monday
      const endDate = new Date('2024-01-14')   // Sunday
      
      const workingDays = getWorkingDaysInRange(startDate, endDate)
      
      // Should not contain Saturday (13th) or Sunday (14th)
      const containsSaturday = workingDays.some(day => day.getDate() === 13)
      const containsSunday = workingDays.some(day => day.getDate() === 14)
      
      expect(containsSaturday).toBe(false)
      expect(containsSunday).toBe(false)
    })
  })

  describe('Real-world scenarios', () => {
    test('3 working days approved should deduct exactly 3 from balance', () => {
      // This tests the original issue: 3 working days should = 3 days deducted
      const startDate = new Date('2024-01-08') // Monday
      const endDate = new Date('2024-01-10')   // Wednesday
      
      const workingDays = calculateWorkingDays(startDate, endDate)
      expect(workingDays).toBe(3) // Exactly 3 working days
      
      // Simulate balance calculation
      const initialBalance = 20
      const usedDays = 0
      const remainingAfter = initialBalance - workingDays
      
      expect(remainingAfter).toBe(17) // 20 - 3 = 17
    })

    test('leave including weekend should only count working days', () => {
      // Friday to Monday (4 calendar days, but only 2 working days)
      const startDate = new Date('2024-01-05') // Friday  
      const endDate = new Date('2024-01-08')   // Monday
      
      const workingDays = calculateWorkingDays(startDate, endDate)
      expect(workingDays).toBe(2) // Only Friday and Monday
      
      // Should only deduct 2 days from balance, not 4
      const initialBalance = 20
      const remainingAfter = initialBalance - workingDays
      expect(remainingAfter).toBe(18) // 20 - 2 = 18, not 16
    })
  })
})