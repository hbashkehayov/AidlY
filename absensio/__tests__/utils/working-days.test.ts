import { describe, test, expect } from '@jest/globals';
import {
  getBulgarianHolidays,
  isHoliday,
  isWorkingDay,
  calculateWorkingDays,
  addWorkingDays,
  getNextWorkingDay,
  getPreviousWorkingDay,
  formatBulgarianDate,
  calculateLeaveBalance
} from '../../src/lib/utils/working-days';

describe('Working Days Utilities', () => {
  describe('getBulgarianHolidays', () => {
    test('should return correct number of holidays for 2024', () => {
      const holidays = getBulgarianHolidays(2024);
      expect(holidays.length).toBeGreaterThan(10);
      
      const newYear = holidays.find(h => h.name === 'Нова година');
      expect(newYear).toBeDefined();
      expect(newYear?.date.getMonth()).toBe(0); // January
      expect(newYear?.date.getDate()).toBe(1);
    });

    test('should include Orthodox Easter dates', () => {
      const holidays = getBulgarianHolidays(2024);
      const easter = holidays.find(h => h.name === 'Великден');
      expect(easter).toBeDefined();
      // Easter 2024 is May 5
      expect(easter?.date.getMonth()).toBe(4); // May
      expect(easter?.date.getDate()).toBe(5);
    });
  });

  describe('isHoliday', () => {
    test('should recognize New Year as holiday', () => {
      const newYear = new Date(2024, 0, 1); // January 1, 2024
      expect(isHoliday(newYear)).toBe(true);
    });

    test('should not recognize regular weekday as holiday', () => {
      const regularDay = new Date(2024, 0, 2); // January 2, 2024
      expect(isHoliday(regularDay)).toBe(false);
    });
  });

  describe('isWorkingDay', () => {
    test('should recognize regular weekday as working day', () => {
      const monday = new Date(2024, 0, 8); // Monday, January 8, 2024
      expect(isWorkingDay(monday)).toBe(true);
    });

    test('should not recognize Saturday as working day', () => {
      const saturday = new Date(2024, 0, 6); // Saturday, January 6, 2024
      expect(isWorkingDay(saturday)).toBe(false);
    });

    test('should not recognize Sunday as working day', () => {
      const sunday = new Date(2024, 0, 7); // Sunday, January 7, 2024
      expect(isWorkingDay(sunday)).toBe(false);
    });

    test('should not recognize holiday as working day', () => {
      const newYear = new Date(2024, 0, 1); // January 1, 2024 (holiday)
      expect(isWorkingDay(newYear)).toBe(false);
    });
  });

  describe('calculateWorkingDays', () => {
    test('should calculate working days excluding weekends', () => {
      // Monday to Friday (5 working days)
      const start = new Date(2024, 0, 8); // Monday, January 8
      const end = new Date(2024, 0, 12); // Friday, January 12
      expect(calculateWorkingDays(start, end)).toBe(5);
    });

    test('should calculate working days excluding weekends and holidays', () => {
      // Period including New Year holiday
      const start = new Date(2024, 0, 1); // January 1 (New Year - holiday)
      const end = new Date(2024, 0, 5); // January 5
      const workingDays = calculateWorkingDays(start, end);
      // January 2, 3, 4, 5 - but 1st is holiday, 6th and 7th are weekend
      expect(workingDays).toBe(4);
    });
  });

  describe('addWorkingDays', () => {
    test('should add working days correctly', () => {
      const friday = new Date(2024, 0, 12); // Friday, January 12
      const result = addWorkingDays(friday, 1);
      // Should skip weekend and return Monday
      expect(result.getDate()).toBe(15); // Monday, January 15
    });

    test('should handle holidays when adding working days', () => {
      const dec30 = new Date(2024, 11, 30); // December 30, 2024
      const result = addWorkingDays(dec30, 3);
      // Should skip New Year and weekends
      expect(result.getFullYear()).toBe(2025);
    });
  });

  describe('getNextWorkingDay', () => {
    test('should return next working day from Friday', () => {
      const friday = new Date(2024, 0, 12);
      const next = getNextWorkingDay(friday);
      expect(next.getDate()).toBe(15); // Monday
    });

    test('should skip holidays', () => {
      const dec31 = new Date(2024, 11, 31); // December 31 (Tuesday)
      const next = getNextWorkingDay(dec31);
      // Jan 1 is New Year (holiday), so should return Jan 2 (Thursday)
      expect(next.getDate()).toBe(2); // January 2, 2025
      expect(next.getFullYear()).toBe(2025);
    });
  });

  describe('getPreviousWorkingDay', () => {
    test('should return previous working day from Monday', () => {
      const monday = new Date(2024, 0, 15);
      const prev = getPreviousWorkingDay(monday);
      expect(prev.getDate()).toBe(12); // Friday
    });
  });

  describe('formatBulgarianDate', () => {
    test('should format date in Bulgarian', () => {
      const date = new Date(2024, 0, 15);
      const formatted = formatBulgarianDate(date);
      expect(formatted).toBe('15 януари 2024 г.');
    });

    test('should handle different months correctly', () => {
      const date = new Date(2024, 5, 10); // June
      const formatted = formatBulgarianDate(date);
      expect(formatted).toBe('10 юни 2024 г.');
    });
  });

  describe('calculateLeaveBalance', () => {
    test('should calculate correct leave balance', () => {
      const totalAllowance = 20;
      const usedLeaves = [
        { start_date: new Date(2024, 0, 15), end_date: new Date(2024, 0, 19) } // 5 working days
      ];
      const pendingLeaves = [
        // Feb 10 (Sat) to Feb 12 (Mon) = only 1 working day (Monday)
        { start_date: new Date(2024, 1, 10), end_date: new Date(2024, 1, 12) } // 1 working day
      ];

      const balance = calculateLeaveBalance(totalAllowance, usedLeaves, pendingLeaves);
      
      expect(balance.totalDays).toBe(20);
      expect(balance.usedDays).toBe(5);
      expect(balance.pendingDays).toBe(1); // Only Monday counts as working day
      expect(balance.remainingDays).toBe(14); // 20 - 5 - 1 = 14
    });

    test('should handle empty leave arrays', () => {
      const balance = calculateLeaveBalance(25, [], []);
      
      expect(balance.totalDays).toBe(25);
      expect(balance.usedDays).toBe(0);
      expect(balance.pendingDays).toBe(0);
      expect(balance.remainingDays).toBe(25);
    });
  });
});