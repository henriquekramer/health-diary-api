import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { IsDay, IsSameDayOrAfter } from '../../lib/validators.js';
import { RECORD_TYPES, type RecordType } from '../record.schema.js';
import { ANY_RECORD_SCHEMA, type RecordDto } from './record.dto.js';

export class ListRecordsQueryDto {
  @ApiProperty({ enum: RECORD_TYPES })
  @IsOptional()
  @IsIn(RECORD_TYPES)
  type?: RecordType;

  // Sem `example`: o Swagger preencheria o campo com ele, e a lista já abriria filtrada.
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

  // A query string é sempre texto; o `Type` converte antes da validação.
  @ApiProperty({ required: false })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page: number = 1;

  @ApiProperty({ required: false })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

export class RecordPageDto {
  @ApiProperty({ type: 'array', items: ANY_RECORD_SCHEMA })
  records: RecordDto[];

  page: number;
  limit: number;

  /** Todos os registros que passam pelos filtros, não só os desta página. */
  total: number;
}
