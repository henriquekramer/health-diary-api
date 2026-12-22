import type { TransformFnParams } from 'class-transformer';

/** Para usar com `@Transform`. Valores que não são texto passam intactos e a validação os recusa. */
export function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export function normalizeEmail({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

/** `america/bahia` vira `America/Bahia`: o Node aceita os dois, mas o MongoDB só o segundo. */
export function normalizeTimeZone({ value }: TransformFnParams): unknown {
  if (typeof value !== 'string') return value;
  try {
    return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return value;
  }
}
