import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';

export const IS_PUBLIC = 'isPublic';

/** Libera a rota de exigir token. Sem esta marcação, toda rota é fechada. */
export function Public(): MethodDecorator {
  return applyDecorators(
    SetMetadata(IS_PUBLIC, true),
    // Tira o cadeado da rota no Swagger.
    ApiOperation({ security: [] }),
  );
}
