import { dayRange, isValidPhone, normalisePhone, overlaps } from './util';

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
