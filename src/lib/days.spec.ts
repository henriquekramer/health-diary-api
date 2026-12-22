import { nextDay } from './days.js';

describe('nextDay', () => {
  it.each([
    ['2026-01-10', '2026-01-11'],
    ['2026-01-31', '2026-02-01'],
    ['2026-12-31', '2027-01-01'],
    ['2024-02-28', '2024-02-29'],
    ['2026-02-28', '2026-03-01'],
  ])('depois de %s vem %s', (day, expected) => {
    expect(nextDay(day)).toBe(expected);
  });
});
