/** Strips formatting and converts +44 to a leading 0: "+44 (0)7700 900123" -> "07700900123". */
export function normalisePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (!digits.startsWith('44')) return digits;
  const rest = digits.slice(2);
  return rest.startsWith('0') ? rest : '0' + rest;
}

export const isValidPhone = (phone: string) => /^0\d{9,10}$/.test(phone);

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** Half-open ranges: 10:00-11:00 and 11:00-12:00 do not overlap. */
export const overlaps = (aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) =>
  aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();

const pad = (n: number) => String(n).padStart(2, '0');

/** Local date as YYYY-MM-DD, the format of <input type="date">. */
export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local time as HH:MM, the format of <input type="time">. */
export const toTimeStr = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** [start of day, start of next day] in local time. */
export function dayRange(dateStr: string): [Date, Date] {
  const [y, m, d] = dateStr.split('-').map(Number);
  return [new Date(y, m - 1, d), new Date(y, m - 1, d + 1)];
}
