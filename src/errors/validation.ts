import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import type { ErrorDetail } from './error-response.js';

/** Valida body, params e query de toda rota que declara um DTO. */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    // Descarta campos que o DTO não declara.
    whitelist: true,
    // Entrega ao controller uma instância do DTO, e não um objeto solto.
    transform: true,
    exceptionFactory: (errors) =>
      new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos.',
        details: toDetails(errors),
      }),
  });
}

/** Achata a árvore de erros do class-validator: um item por regra quebrada. */
export function toDetails(errors: ValidationError[], parentPath = ''): ErrorDetail[] {
  return errors.flatMap((error) => {
    const path = parentPath ? `${parentPath}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => ({ path, message }));

    return [...own, ...toDetails(error.children ?? [], path)];
  });
}
