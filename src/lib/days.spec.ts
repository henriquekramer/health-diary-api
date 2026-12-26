import { addDays, resolvePeriod, today } from './days.js';

const SAO_PAULO = 'America/Sao_Paulo';

describe('addDays', () => {
  it.each([
    ['2026-01-10', 1, '2026-01-11'],
    ['2026-01-31', 1, '2026-02-01'],
    ['2024-02-28', 1, '2024-02-29'],
    ['2026-02-28', 1, '2026-03-01'],
    ['2026-01-10', -29, '2025-12-12'],
  ])('%s com %d dia(s) dá %s', (day, days, expected) => {
    expect(addDays(day, days)).toBe(expected);
  });
});

describe('com o relógio em 12/01/2026, 02:30Z', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-01-12T02:30:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('today segue o fuso', () => {
    expect(today(SAO_PAULO)).toBe('2026-01-11');
    expect(today('Asia/Tokyo')).toBe('2026-01-12');
  });

  it.each([
    ['nada', {}, { from: '2025-12-13', to: '2026-01-11' }],
    ['só to', { to: '2025-06-30' }, { from: '2025-06-01', to: '2025-06-30' }],
    ['só from', { from: '2026-01-05' }, { from: '2026-01-05', to: '2026-01-11' }],
    ['from no futuro', { from: '2026-02-01' }, { from: '2026-02-01', to: '2026-02-01' }],
    ['os dois', { from: '2025-03-01', to: '2025-03-02' }, { from: '2025-03-01', to: '2025-03-02' }],
  ])('resolvePeriod com %s', (_case, query, expected) => {
    expect(resolvePeriod(query, SAO_PAULO)).toEqual(expected);
  });

  it('resolvePeriod aceita 366 dias e recusa 367', () => {
    const longest = { from: '2024-01-01', to: '2024-12-31' };

    expect(resolvePeriod(longest, SAO_PAULO)).toEqual(longest);
    expect(() => resolvePeriod({ ...longest, to: '2025-01-01' }, SAO_PAULO)).toThrow(
      'Dados inválidos.',
    );
    // Também quando o fim é o padrão, hoje.
    expect(() => resolvePeriod({ from: '2025-01-10' }, SAO_PAULO)).toThrow('Dados inválidos.');
  });
});
