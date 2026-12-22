import { ApiProperty } from '@nestjs/swagger';
import type { RecordDocument } from '../record.schema.js';

class BaseRecordDto {
  id: string;
  occurredAt: Date;
  notes?: string;
  createdAt: Date;
}

export class GlucoseRecordDto extends BaseRecordDto {
  @ApiProperty({ enum: ['glucose'] })
  type: 'glucose';

  value: number;
  fasting: boolean;
}

export function toRecordDto(record: RecordDocument): GlucoseRecordDto {
  return {
    id: record.id,
    type: record.type,
    occurredAt: record.occurredAt,
    value: record.value,
    fasting: record.fasting,
    notes: record.notes,
    createdAt: record.createdAt,
  };
}
