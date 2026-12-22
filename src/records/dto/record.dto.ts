import { ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { DOSE_STATUSES, type DoseStatus, type RecordDocument } from '../record.schema.js';

class BaseRecordDto {
  id: string;
  occurredAt: Date;
  notes?: string;
  createdAt: Date;
}

export class BloodPressureRecordDto extends BaseRecordDto {
  @ApiProperty({ enum: ['blood-pressure'] })
  type: 'blood-pressure';

  systolic: number;
  diastolic: number;
}

export class GlucoseRecordDto extends BaseRecordDto {
  @ApiProperty({ enum: ['glucose'] })
  type: 'glucose';

  value: number;
  fasting: boolean;
}

export class WeightRecordDto extends BaseRecordDto {
  @ApiProperty({ enum: ['weight'] })
  type: 'weight';

  value: number;
}

export class SymptomRecordDto extends BaseRecordDto {
  @ApiProperty({ enum: ['symptom'] })
  type: 'symptom';

  description: string;
  intensity: number;
}

export class DoseRecordDto extends BaseRecordDto {
  @ApiProperty({ enum: ['dose'] })
  type: 'dose';

  medicationName: string;

  @ApiProperty({ enum: DOSE_STATUSES })
  status: DoseStatus;
}

export type RecordDto =
  BloodPressureRecordDto | GlucoseRecordDto | WeightRecordDto | SymptomRecordDto | DoseRecordDto;

/** Descreve no Swagger "um destes cinco formatos"; o tipo `RecordDto` não existe em execução. */
export const ANY_RECORD_SCHEMA = {
  oneOf: [
    BloodPressureRecordDto,
    GlucoseRecordDto,
    WeightRecordDto,
    SymptomRecordDto,
    DoseRecordDto,
  ].map((dto) => ({ $ref: getSchemaPath(dto) })),
};

export function toRecordDto(record: RecordDocument): RecordDto {
  const common = {
    id: record.id,
    occurredAt: record.occurredAt,
    notes: record.notes,
    createdAt: record.createdAt,
  };

  switch (record.type) {
    case 'blood-pressure':
      return {
        ...common,
        type: record.type,
        systolic: record.systolic,
        diastolic: record.diastolic,
      };
    case 'glucose':
      return { ...common, type: record.type, value: record.value, fasting: record.fasting };
    case 'weight':
      return { ...common, type: record.type, value: record.value };
    case 'symptom':
      return {
        ...common,
        type: record.type,
        description: record.description,
        intensity: record.intensity,
      };
    case 'dose':
      return {
        ...common,
        type: record.type,
        medicationName: record.medicationName,
        status: record.status,
      };
  }
}
