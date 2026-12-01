import { rowsToSlot, toHHMM } from './slot-grid';

const range = (a: number, b: number) => {
  const s = rowsToSlot('s1', a, b);
  return `${toHHMM(s.startMin)}-${toHHMM(s.endMin)}`;
};

describe('rowsToSlot (08:00 start, 15-minute rows)', () => {
  it('click books one hour from that row', () => {
    expect(range(8, 8)).toBe('10:00-11:00');
  });
  it('click near the end is clamped to 18:00', () => {
    expect(range(39, 39)).toBe('17:45-18:00');
  });
  it('drag down covers both end rows', () => {
    expect(range(8, 13)).toBe('10:00-11:30');
  });
  it('drag up gives the same range', () => {
    expect(range(13, 8)).toBe('10:00-11:30');
  });
});
