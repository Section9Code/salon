/** Strips formatting and converts +44 to a leading 0: "+44 (0)7700 900123" -> "07700900123". */
export function normalisePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (!digits.startsWith('44')) return digits;
  const rest = digits.slice(2);
  return rest.startsWith('0') ? rest : '0' + rest;
}

/** Every prefix of every word in a name, lowercase: "Jo Smith" -> j, jo, s, sm, smi, smit, smith.
    Stored on the customer so Firestore can match the start of any word, surname included. */
export const nameKeys = (name: string) => [
  ...new Set(name.toLowerCase().split(/[\s-]+/).filter(Boolean).flatMap((w) => Array.from(w, (_, i) => w.slice(0, i + 1)))),
];

export const isValidPhone = (phone: string) => /^0\d{9,10}$/.test(phone);

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** Half-open ranges: 10:00-11:00 and 11:00-12:00 do not overlap. */
export const overlaps = (aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) =>
  aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();

interface Booked { id: string; status: string; start: { toDate(): Date }; end: { toDate(): Date } }
/** The bookings that clash with [start, end): overlapping, not cancelled, and not the booking being edited. */
export const clashesWith = <T extends Booked>(bookings: T[], start: Date, end: Date, selfId?: string) =>
  bookings.filter((b) => b.id !== selfId && b.status !== 'cancelled' && overlaps(start, end, b.start.toDate(), b.end.toDate()));

const pad = (n: number) => String(n).padStart(2, '0');

/** Local date as YYYY-MM-DD, the format of <input type="date">. */
export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local time as HH:MM, the format of <input type="time">. */
export const toTimeStr = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface Schedule { days?: number[]; startDate?: string; endDate?: string; excludedDates?: string[] }

/** Does a class with this schedule run on the YYYY-MM-DD date? */
export function runsOn(s: Schedule, date: string): boolean {
  if (!s.startDate || !s.endDate || date < s.startDate || date > s.endDate) return false;
  return !!s.days?.includes(dayRange(date)[0].getDay()) && !s.excludedDates?.includes(date);
}

export type View = 'day' | 'week' | 'month';

export const UPCOMING = ['Today', 'This week', 'Next week', 'Later'] as const;
/** Which upcoming group a start time falls in, relative to now. Weeks start on Monday. */
export function upcomingGroup(start: Date, now: Date): (typeof UPCOMING)[number] {
  const today = toDateStr(now);
  const thisWeekEnd = viewRange(today, 'week')[1];
  const nextWeekEnd = new Date(thisWeekEnd.getFullYear(), thisWeekEnd.getMonth(), thisWeekEnd.getDate() + 7);
  if (start < dayRange(today)[1]) return 'Today';
  return start < thisWeekEnd ? 'This week' : start < nextWeekEnd ? 'Next week' : 'Later';
}

/** [start, end) of the day, Monday-start week, or month containing the YYYY-MM-DD date. */
export function viewRange(date: string, view: View): [Date, Date] {
  const [from] = dayRange(date);
  const y = from.getFullYear(), m = from.getMonth(), d = from.getDate();
  if (view === 'month') return [new Date(y, m, 1), new Date(y, m + 1, 1)];
  if (view === 'week') {
    const monday = d - ((from.getDay() + 6) % 7);
    return [new Date(y, m, monday), new Date(y, m, monday + 7)];
  }
  return [from, new Date(y, m, d + 1)];
}

/** Moves the date by n days, weeks, or months (months land on the 1st, avoiding 31 Jan + 1 = 3 Mar). */
export function shiftDate(date: string, view: View, n: number): string {
  const [from] = dayRange(date);
  const y = from.getFullYear(), m = from.getMonth(), d = from.getDate();
  if (view === 'month') return toDateStr(new Date(y, m + n, 1));
  return toDateStr(new Date(y, m, d + n * (view === 'week' ? 7 : 1)));
}

/** Each YYYY-MM-DD date in [from, to). */
export function datesIn(from: Date, to: Date): string[] {
  const out: string[] = [];
  for (let d = new Date(from); d < to; d.setDate(d.getDate() + 1)) out.push(toDateStr(d));
  return out;
}

/** [start of day, start of next day] in local time. */
export function dayRange(dateStr: string): [Date, Date] {
  const [y, m, d] = dateStr.split('-').map(Number);
  return [new Date(y, m - 1, d), new Date(y, m - 1, d + 1)];
}

/** After markAllAsTouched: put the cursor in the first field that still needs fixing. */
export const focusFirstInvalid = (root: HTMLElement) =>
  setTimeout(() => root.querySelector<HTMLElement>('input.ng-invalid, select.ng-invalid, textarea.ng-invalid')?.focus());
