import { ApiProperty, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PageQueryDto } from '../../lib/page-query.dto.js';
import { PeriodQueryDto } from '../../lib/period-query.dto.js';
import { RECORD_TYPES, type RecordType } from '../record.schema.js';
import { ANY_RECORD_SCHEMA, type RecordDto } from './record.dto.js';

export class ListRecordsQueryDto extends IntersectionType(PeriodQueryDto, PageQueryDto) {
  @ApiProperty({ enum: RECORD_TYPES })
  @IsOptional()
  @IsIn(RECORD_TYPES)
  type?: RecordType;
}

export class RecordPageDto {
  @ApiProperty({ type: 'array', items: ANY_RECORD_SCHEMA })
  records: RecordDto[];

  page: number;
  limit: number;

  /** Todos os registros que passam pelos filtros, não só os desta página. */
  total: number;
}
