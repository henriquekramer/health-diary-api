import { round } from './round.js';

describe('round', () => {
  it.each([
    [95.25, 95.3],
    [33.333, 33.3],
    [66.666, 66.7],
    [75, 75],
    [0, 0],
  ])('leva %d a %d', (value, expected) => {
    expect(round(value)).toBe(expected);
  });
});
