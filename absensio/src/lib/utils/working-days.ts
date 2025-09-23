import { addDays, isWeekend, getYear, getDay } from 'date-fns';

interface Holiday {
  date: Date;
  name: string;
  isSubstitute?: boolean;
}

export function getBulgarianHolidays(year: number): Holiday[] {
  const holidays: Holiday[] = [
    { date: new Date(year, 0, 1), name: "Нова година" },
    { date: new Date(year, 2, 3), name: "Национален празник" },
    { date: new Date(year, 4, 1), name: "Ден на труда" },
    { date: new Date(year, 4, 6), name: "Гергьовден, Ден на храбростта" },
    { date: new Date(year, 4, 24), name: "Ден на българската просвета и култура" },
    { date: new Date(year, 8, 6), name: "Ден на Съединението" },
    { date: new Date(year, 8, 22), name: "Ден на независимостта" },
    { date: new Date(year, 11, 24), name: "Бъдни вечер" },
    { date: new Date(year, 11, 25), name: "Коледа" },
    { date: new Date(year, 11, 26), name: "Втори ден на Коледа" }
  ];

  const easter = calculateOrthodoxEaster(year);
  holidays.push(
    { date: new Date(easter.getTime() - 2 * 24 * 60 * 60 * 1000), name: "Велики петък" },
    { date: new Date(easter.getTime() - 1 * 24 * 60 * 60 * 1000), name: "Велика събота" },
    { date: easter, name: "Великден" },
    { date: new Date(easter.getTime() + 1 * 24 * 60 * 60 * 1000), name: "Втори ден на Великден" }
  );

  // Add substitute holidays for holidays that fall on weekends
  const substituteHolidays: Holiday[] = [];
  
  holidays.forEach(holiday => {
    const dayOfWeek = getDay(holiday.date);
    
    // If holiday falls on Saturday or Sunday, add Monday as a substitute day off
    if (dayOfWeek === 6 || dayOfWeek === 0) { // 6 = Saturday, 0 = Sunday
      let substituteDate = holiday.date;
      
      // Find the next Monday
      if (dayOfWeek === 6) { // Saturday
        substituteDate = addDays(holiday.date, 2);
      } else if (dayOfWeek === 0) { // Sunday
        substituteDate = addDays(holiday.date, 1);
      }
      
      // Check if this Monday isn't already a holiday
      const mondayIsHoliday = holidays.some(h => 
        h.date.getDate() === substituteDate.getDate() &&
        h.date.getMonth() === substituteDate.getMonth() &&
        h.date.getFullYear() === substituteDate.getFullYear()
      );
      
      if (!mondayIsHoliday) {
        substituteHolidays.push({
          date: substituteDate,
          name: `Почивен ден (за ${holiday.name})`,
          isSubstitute: true
        });
      }
    }
  });
  
  return [...holidays, ...substituteHolidays];
}

function calculateOrthodoxEaster(year: number): Date {
  const a = year % 19;
  const b = year % 4;
  const c = year % 7;
  const d = (19 * a + 15) % 30;
  const e = (2 * b + 4 * c + 6 * d + 6) % 7;
  const day = 4 + d + e;
  
  if (day > 30) {
    return new Date(year, 4, day - 30);
  } else {
    return new Date(year, 3, day);
  }
}

export function isHoliday(date: Date, holidays?: Holiday[]): boolean {
  const year = getYear(date);
  const holidayList = holidays || getBulgarianHolidays(year);
  
  return holidayList.some(holiday => {
    return holiday.date.getDate() === date.getDate() &&
           holiday.date.getMonth() === date.getMonth() &&
           holiday.date.getFullYear() === date.getFullYear();
  });
}

export function isWorkingDay(date: Date, holidays?: Holiday[]): boolean {
  return !isWeekend(date) && !isHoliday(date, holidays);
}

export function calculateWorkingDays(
  startDate: Date, 
  endDate: Date,
  excludeHolidays: boolean = true
): number {
  let workingDays = 0;
  let currentDate = new Date(startDate);
  const holidays = excludeHolidays ? getBulgarianHolidays(getYear(startDate)) : [];
  
  while (currentDate <= endDate) {
    if (isWorkingDay(currentDate, holidays)) {
      workingDays++;
    }
    currentDate = addDays(currentDate, 1);
  }
  
  return workingDays;
}

export function getWorkingDaysInRange(
  startDate: Date, 
  endDate: Date,
  excludeHolidays: boolean = true
): Date[] {
  const workingDays: Date[] = [];
  let currentDate = new Date(startDate);
  const holidays = excludeHolidays ? getBulgarianHolidays(getYear(startDate)) : [];
  
  while (currentDate <= endDate) {
    if (isWorkingDay(currentDate, holidays)) {
      workingDays.push(new Date(currentDate));
    }
    currentDate = addDays(currentDate, 1);
  }
  
  return workingDays;
}

export function addWorkingDays(startDate: Date, daysToAdd: number): Date {
  let addedDays = 0;
  let currentDate = new Date(startDate);
  const holidays = getBulgarianHolidays(getYear(startDate));
  
  while (addedDays < daysToAdd) {
    currentDate = addDays(currentDate, 1);
    if (isWorkingDay(currentDate, holidays)) {
      addedDays++;
    }
  }
  
  return currentDate;
}

export function getNextWorkingDay(date: Date): Date {
  let nextDay = addDays(date, 1);
  
  while (!isWorkingDay(nextDay)) {
    nextDay = addDays(nextDay, 1);
  }
  
  return nextDay;
}

export function getPreviousWorkingDay(date: Date): Date {
  let previousDay = addDays(date, -1);
  
  while (!isWorkingDay(previousDay)) {
    previousDay = addDays(previousDay, -1);
  }
  
  return previousDay;
}

export function formatBulgarianDate(date: Date): string {
  const months = [
    'януари', 'февруари', 'март', 'април', 'май', 'юни',
    'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'
  ];
  
  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  
  return `${day} ${month} ${year} г.`;
}

export interface LeaveBalance {
  totalDays: number;
  usedDays: number;
  remainingDays: number;
  pendingDays: number;
}

export function calculateLeaveBalance(
  totalAllowance: number,
  usedLeaves: { start_date: Date; end_date: Date }[],
  pendingLeaves: { start_date: Date; end_date: Date }[] = []
): LeaveBalance {
  const usedDays = usedLeaves.reduce((total, leave) => {
    return total + calculateWorkingDays(leave.start_date, leave.end_date);
  }, 0);
  
  const pendingDays = pendingLeaves.reduce((total, leave) => {
    return total + calculateWorkingDays(leave.start_date, leave.end_date);
  }, 0);
  
  return {
    totalDays: totalAllowance,
    usedDays,
    remainingDays: totalAllowance - usedDays - pendingDays,
    pendingDays
  };
}