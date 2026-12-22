import { isISO8601, ValidateBy, type ValidationArguments } from 'class-validator';

// O isISO8601 confere o calendário, mas aceita formatos que o `Date` não entende, como `2026-W10-1`.
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** Data e hora com fuso explícito, até o momento atual. */
export function IsPastDateTime(): PropertyDecorator {
  return ValidateBy({
    name: 'isPastDateTime',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' &&
        DATE_TIME.test(value) &&
        isISO8601(value, { strict: true }) &&
        new Date(value).getTime() <= Date.now(),
      defaultMessage: () =>
        '$property deve ter data, hora e fuso, como 2026-01-10T08:00:00-03:00, e não pode estar no futuro',
    },
  });
}

/** Número menor que o de outro campo do mesmo DTO. */
export function IsLessThan(property: string): PropertyDecorator {
  return ValidateBy({
    name: 'isLessThan',
    validator: {
      validate: (value: unknown, args?: ValidationArguments) => {
        const other = (args?.object as Record<string, unknown> | undefined)?.[property];
        return typeof value === 'number' && typeof other === 'number' && value < other;
      },
      defaultMessage: () => `$property deve ser menor que ${property}`,
    },
  });
}

/** O `maxDecimalPlaces` do `IsNumber` quebra com números como `1e-7`, e a API responderia 500. */
export function HasMaxDecimalPlaces(places: number): PropertyDecorator {
  return ValidateBy({
    name: 'hasMaxDecimalPlaces',
    validator: {
      validate: (value: unknown) =>
        Number.isFinite(value) && Number((value as number).toFixed(places)) === value,
      defaultMessage: () => `$property deve ser um número com até ${places} casa(s) decimal(is)`,
    },
  });
}
