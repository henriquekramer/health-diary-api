import { BadRequestException } from '@nestjs/common';

/** Dias `AAAA-MM-DD`, ambos inclusos. */
export type Period = { from: string; to: string };

const DEFAULT_PERIOD_DAYS = 30;
const MAX_PERIOD_DAYS = 366;

/** Soma dias no calendário, sem envolver fuso. Com número negativo, volta. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** O dia de hoje naquele fuso. */
export function today(timezone: string): string {
  // O formato `en-CA` já é AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
}

/** Completa o que não foi enviado e recusa períodos longos demais. */
export function resolvePeriod(query: Partial<Period>, timezone: string): Period {
  const to = query.to ?? endFor(query.from, timezone);
  const from = query.from ?? addDays(to, 1 - DEFAULT_PERIOD_DAYS);

  // No formato AAAA-MM-DD, a ordem do texto é a ordem do calendário.
  if (addDays(from, MAX_PERIOD_DAYS) <= to) {
    const message = `O período pode ter no máximo ${MAX_PERIOD_DAYS} dias.`;
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Dados inválidos.',
      details: [{ path: 'from', message }],
    });
  }
  return { from, to };
}

/** Hoje, ou o próprio começo quando ele está no futuro. */
function endFor(from: string | undefined, timezone: string): string {
  const day = today(timezone);
  return from && from > day ? from : day;
}

/**
 * Condição do MongoDB para o período, usada dentro de `$expr`. O fim é o começo do dia seguinte,
 * excluído, para pegar o último dia todo.
 */
export function withinDays({ from, to }: Partial<Period>, timezone: string) {
  return {
    $and: [
      ...(from ? [{ $gte: ['$occurredAt', startOfDay(from, timezone)] }] : []),
      ...(to ? [{ $lt: ['$occurredAt', startOfDay(addDays(to, 1), timezone)] }] : []),
    ],
  };
}

/**
 * Expressão do MongoDB para o instante em que o dia começa naquele fuso. O banco acerta até os dias
 * em que o relógio pula a meia-noite, no início do horário de verão.
 */
function startOfDay(day: string, timezone: string) {
  return { $dateFromString: { dateString: day, format: '%Y-%m-%d', timezone } };
}
