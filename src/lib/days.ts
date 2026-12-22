/** O dia seguinte no calendário, sem envolver fuso. */
export function nextDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Expressão do MongoDB para o instante em que o dia começa naquele fuso. O banco acerta até os dias
 * em que o relógio pula a meia-noite, no início do horário de verão.
 */
export function startOfDay(day: string, timezone: string) {
  return { $dateFromString: { dateString: day, format: '%Y-%m-%d', timezone } };
}
