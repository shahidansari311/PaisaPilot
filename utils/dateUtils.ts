export const getMonthKey = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const getLocalDateString = (d: Date = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatLocalTimestamp = (d: Date = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const secs = String(d.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${mins}:${secs}`;
};

export const toLocalDateTimeString = (dateYmd: string, refDate: Date = new Date()) => {
  const hours = String(refDate.getHours()).padStart(2, '0');
  const mins = String(refDate.getMinutes()).padStart(2, '0');
  const secs = String(refDate.getSeconds()).padStart(2, '0');
  return `${dateYmd}T${hours}:${mins}:${secs}`;
};

export const isValidYmdDate = (dateStr: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
};

export function getMonthRange(referenceDate: Date, startDay: number): { start: string, end: string } {
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const currentDay = referenceDate.getDate();

  let startYear = currentYear;
  let startMonth = currentMonth;

  const maxDaysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const effectiveStartDayThisMonth = Math.min(startDay, maxDaysInCurrentMonth);

  if (currentDay < effectiveStartDayThisMonth) {
    // We are in the "previous" billing month
    startMonth -= 1;
    if (startMonth < 0) {
      startMonth = 11;
      startYear -= 1;
    }
  }

  const maxDaysInStartMonth = new Date(startYear, startMonth + 1, 0).getDate();
  const actualStartDay = Math.min(startDay, maxDaysInStartMonth);
  
  const maxDaysInEndMonth = new Date(startYear, startMonth + 2, 0).getDate();
  const actualEndDay = Math.min(startDay, maxDaysInEndMonth);

  const startDate = new Date(startYear, startMonth, actualStartDay, 0, 0, 0, 0);
  const endDate = new Date(startYear, startMonth + 1, actualEndDay, 0, 0, 0, 0);

  const formatLocal = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    const secs = String(d.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${mins}:${secs}`;
  };

  return {
    start: formatLocal(startDate),
    end: formatLocal(endDate)
  };
}

export function getDisplayMonth(referenceDate: Date, startDay: number): string {
  const { start, end } = getMonthRange(referenceDate, startDay);
  const startDate = new Date(start);
  const endDate = new Date(end);
  endDate.setDate(endDate.getDate() - 1);

  if (startDay === 1) {
    return startDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  } else {
    const startStr = startDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const endStr = endDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return `${startStr} - ${endStr}`;
  }
}

export function addMonths(date: Date, numMonths: number): Date {
  const newDate = new Date(date);
  newDate.setMonth(newDate.getMonth() + numMonths);
  return newDate;
}
