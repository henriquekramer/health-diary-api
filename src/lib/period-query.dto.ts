import { ApiProperty } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { IsDay, IsSameDayOrAfter } from './validators.js';

/** Os filtros de período, iguais em toda rota que os aceita. */
export class PeriodQueryDto {
  // Sem `example`: o Swagger preencheria o campo com ele, e a consulta já abriria filtrada.
  @ApiProperty({
    format: 'date',
    description: 'Primeiro dia, no fuso do paciente. Ex.: 2026-01-01',
  })
  @IsOptional()
  @IsDay()
  from?: string;

  @ApiProperty({ format: 'date', description: 'Último dia, incluso. Ex.: 2026-01-31' })
  @IsOptional()
  @IsDay()
  @IsSameDayOrAfter('from')
  to?: string;
}
