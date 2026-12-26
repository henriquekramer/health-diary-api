import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { PeriodQueryDto } from '../../lib/period-query.dto.js';
import { RECORD_TYPES, type RecordType } from '../record.schema.js';
import { ANY_RECORD_SCHEMA, type RecordDto } from './record.dto.js';

export class ListRecordsQueryDto extends PeriodQueryDto {
  @ApiProperty({ enum: RECORD_TYPES })
  @IsOptional()
  @IsIn(RECORD_TYPES)
  type?: RecordType;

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
