import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  HasMaxDecimalPlaces,
  IsDay,
  IsLessThan,
  IsPastDateTime,
  IsSameDayOrAfter,
} from './validators.js';

class Example {
  @IsPastDateTime()
  at: string;
}

function isValid(at: unknown): boolean {
  return validateSync(plainToInstance(Example, { at })).length === 0;
}

describe('IsPastDateTime', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-06-15T11:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(['2026-01-10T08:00:00-03:00', '2026-01-10T08:00Z', '2024-02-29T10:00:00.123Z'])(
    'aceita %s',
    (at) => {
      expect(isValid(at)).toBe(true);
    },
  );

  it.each([
    ['sem fuso', '2026-01-10T08:00:00'],
    ['só a data', '2026-01-10'],
    ['dia que não existe', '2026-02-30T10:00:00Z'],
    ['semana do ano', '2026-W10-1T10:00:00Z'],
    ['hora sem minutos', '2026-01-10T08Z'],
    ['número', 1767000000000],
    ['nulo', null],
    ['ausente', undefined],
  ])('recusa %s', (_case, at) => {
    expect(isValid(at)).toBe(false);
  });

  it('aceita agora e recusa um segundo depois', () => {
    expect(isValid('2026-06-15T11:00:00Z')).toBe(true);
    expect(isValid('2026-06-15T11:00:01Z')).toBe(false);
  });

  it('leva o fuso em conta', () => {
    expect(isValid('2026-06-15T08:00:00-03:00')).toBe(true);
    expect(isValid('2026-06-15T09:00:00-03:00')).toBe(false);
  });
});

describe('IsLessThan', () => {
  class Range {
    max: unknown;

    @IsLessThan('max')
    min: unknown;
  }

  it.each([
    [1, 2, true],
    [2, 2, false],
    [3, 2, false],
    ['1', 2, false],
    [1, '2', false],
    [1, undefined, false],
  ])('%j e %j: %j', (min, max, expected) => {
    expect(validateSync(plainToInstance(Range, { min, max })).length === 0).toBe(expected);
  });
});

describe('HasMaxDecimalPlaces', () => {
  class Example {
    @HasMaxDecimalPlaces(1)
    value: unknown;
  }

  it.each([
    [70, true],
    [70.5, true],
    [0.1 + 0.7, false], // 0.7999999999999999
    [70.55, false],
    [1e-7, false],
    [Infinity, false],
    [NaN, false],
    ['70.5', false],
  ])('%j: %j', (value, expected) => {
    expect(validateSync(plainToInstance(Example, { value })).length === 0).toBe(expected);
  });

  it('aceita todo peso com uma casa', () => {
    const weights = Array.from({ length: 5000 }, (_, i) =>
      Number(`${Math.floor(i / 10)}.${i % 10}`),
    );

    for (const value of weights) {
      expect(validateSync(plainToInstance(Example, { value }))).toEqual([]);
    }
  });
});

describe('IsDay', () => {
  class Example {
    @IsDay()
    day: unknown;
  }

  it.each([
    ['2026-01-10', true],
    ['2024-02-29', true],
    ['1900-01-01', true],
    ['2099-12-31', true],
    ['2026-02-30', false],
    ['2026-02-29', false],
    ['2026-1-1', false],
    ['20260110', false],
    ['2026-W10-1', false],
    ['1899-12-31', false],
    ['2100-01-01', false],
    ['2026-01-10T00:00:00Z', false],
    ['', false],
    [['2026-01-10'], false],
    [undefined, false],
  ])('%j: %j', (day, expected) => {
    expect(validateSync(plainToInstance(Example, { day })).length === 0).toBe(expected);
  });
});

describe('IsSameDayOrAfter', () => {
  class Period {
    from?: unknown;

    @IsSameDayOrAfter('from')
    to: unknown;
  }

  it.each([
    ['2026-01-10', '2026-01-10', true],
    ['2026-01-10', '2026-02-01', true],
    ['2026-01-10', '2026-01-09', false],
    [undefined, '2026-01-10', true],
  ])('de %j até %j: %j', (from, to, expected) => {
    expect(validateSync(plainToInstance(Period, { from, to })).length === 0).toBe(expected);
  });
});
