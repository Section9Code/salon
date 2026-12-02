import { clashesWith, datesIn, dayRange, isValidPhone, nameKeys, normalisePhone, overlaps, runsOn, shiftDate, toDateStr, upcomingGroup, viewRange } from './util';

describe('viewRange / shiftDate', () => {
  const r = (d: string, v: 'day' | 'week' | 'month') => viewRange(d, v).map(toDateStr).join(' to ');
  it('day, Monday-start week, month', () => {
    expect(r('2026-12-03', 'day')).toBe('2026-12-03 to 2026-12-04');
    expect(r('2026-12-03', 'week')).toBe('2026-11-30 to 2026-12-07'); // Thu -> Mon..Sun
    expect(r('2026-12-06', 'week')).toBe('2026-11-30 to 2026-12-07'); // Sun belongs to the week before
    expect(r('2026-12-03', 'month')).toBe('2026-12-01 to 2027-01-01');
  });
  it('shifts by the view unit', () => {
    expect(shiftDate('2026-12-31', 'day', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-12-03', 'week', -1)).toBe('2026-11-26');
    expect(shiftDate('2027-01-31', 'month', 1)).toBe('2027-02-01');
  });
  it('lists dates in a range', () => {
    const [from, to] = viewRange('2026-12-03', 'week');
    expect(datesIn(from, to)).toHaveLength(7);
  });
});

describe('runsOn', () => {
  // Mon, Tue, Thu from 1 Sep 2026 to 28 Feb 2027, off on Mon 26 Oct 2026.
  const s = { days: [1, 2, 4], startDate: '2026-09-01', endDate: '2027-02-28', excludedDates: ['2026-10-26'] };
  it('runs on scheduled weekdays inside the range', () => {
    expect(runsOn(s, '2026-09-01')).toBe(true); // Tue, first day
    expect(runsOn(s, '2026-09-07')).toBe(true); // Mon
    expect(runsOn(s, '2027-02-25')).toBe(true); // Thu
  });
  it('does not run on other weekdays, outside the range, or on excluded dates', () => {
    expect(runsOn(s, '2026-09-02')).toBe(false); // Wed
    expect(runsOn(s, '2026-08-31')).toBe(false); // Mon, before start
    expect(runsOn(s, '2027-03-01')).toBe(false); // Mon, after end
    expect(runsOn(s, '2026-10-26')).toBe(false); // Mon, excluded
  });
  it('treats a class with no schedule as never running', () => {
    expect(runsOn({}, '2026-09-07')).toBe(false);
  });
});

const t = (hhmm: string) => new Date(`2027-01-05T${hhmm}:00`);

describe('overlaps', () => {
  it('detects overlap', () => {
    expect(overlaps(t('10:00'), t('11:00'), t('10:30'), t('11:30'))).toBe(true);
    expect(overlaps(t('10:00'), t('12:00'), t('10:30'), t('11:00'))).toBe(true);
  });
  it('treats touching edges as no clash', () => {
    expect(overlaps(t('10:00'), t('11:00'), t('11:00'), t('12:00'))).toBe(false);
    expect(overlaps(t('11:00'), t('12:00'), t('10:00'), t('11:00'))).toBe(false);
  });
});

describe('normalisePhone', () => {
  it('normalises UK formats', () => {
    expect(normalisePhone('+44 7700 900123')).toBe('07700900123');
    expect(normalisePhone('+44 (0)7700 900123')).toBe('07700900123');
    expect(normalisePhone('07700-900-123')).toBe('07700900123');
    expect(normalisePhone('0161 496 0000')).toBe('01614960000');
  });
  it('validates', () => {
    expect(isValidPhone('07700900123')).toBe(true);
    expect(isValidPhone('7700900123')).toBe(false);
    expect(isValidPhone('0770')).toBe(false);
  });
});

describe('dayRange', () => {
  it('covers one local day', () => {
    const [from, to] = dayRange('2027-03-28');
    expect(from.getDate()).toBe(28);
    expect(to.getDate()).toBe(29);
    expect(to.getHours()).toBe(0);
  });
});

describe('upcomingGroup', () => {
  const now = new Date(2026, 11, 2, 9); // Wed 2 Dec 2026
  const g = (d: number, h = 10) => upcomingGroup(new Date(2026, 11, d, h), now);
  it('splits today, rest of this week, next week, later', () => {
    expect(g(2, 23)).toBe('Today');
    expect(g(3, 0)).toBe('This week');
    expect(g(6)).toBe('This week'); // Sunday ends the week
    expect(g(7)).toBe('Next week');
    expect(g(13)).toBe('Next week');
    expect(g(14)).toBe('Later');
  });
});

describe('clashesWith', () => {
  const at = (h: number) => ({ toDate: () => new Date(2026, 11, 2, h) });
  const b = (id: string, from: number, to: number, status = 'booked') => ({ id, status, start: at(from), end: at(to) });
  const ids = (list: { id: string }[]) => list.map((x) => x.id).join();
  it('keeps overlapping bookings, skips cancelled ones and the booking being edited', () => {
    const day = [b('a', 9, 10), b('b', 10, 11), b('c', 10, 12, 'cancelled'), b('d', 11, 12), b('e', 10, 11, 'completed')];
    const [start, end] = [new Date(2026, 11, 2, 10), new Date(2026, 11, 2, 11)];
    expect(ids(clashesWith(day, start, end))).toBe('b,e');
    expect(ids(clashesWith(day, start, end, 'b'))).toBe('e');
  });
});

describe('nameKeys', () => {
  it('lists every prefix of every word, lowercase, once', () => {
    expect(nameKeys('Jo Smith').join()).toBe('j,jo,s,sm,smi,smit,smith');
    expect(nameKeys(' Ann-Marie  Ant ')).toContain('marie');
    expect(nameKeys('Al Ali').join()).toBe('a,al,ali');
  });
});
