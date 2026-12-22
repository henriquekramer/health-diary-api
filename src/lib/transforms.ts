import type { TransformFnParams } from 'class-transformer';

/** Para usar com `@Transform`. Valores que não são texto passam intactos e a validação os recusa. */
export function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export function normalizeEmail({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}
