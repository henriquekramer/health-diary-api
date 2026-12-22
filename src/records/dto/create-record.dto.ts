import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { trim } from '../../lib/transforms.js';
import { IsLessThan, IsPastDateTime } from '../../lib/validators.js';
import { DOSE_STATUSES, type DoseStatus } from '../record.schema.js';

class CreateRecordDto {
  @ApiProperty({ format: 'date-time', example: '2026-01-10T08:00:00-03:00' })
  @IsPastDateTime()
  occurredAt: string;

  // O IsOptional deixaria `null` passar sem validar.
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 1000)
  notes?: string;
}

// As faixas só barram erro de digitação; não dizem o que é saudável.
export class CreateBloodPressureDto extends CreateRecordDto {
  @IsInt()
  @Min(50)
  @Max(300)
  systolic: number;

  @IsInt()
  @Min(20)
  @Max(200)
  @IsLessThan('systolic')
  diastolic: number;
}

export class CreateGlucoseDto extends CreateRecordDto {
  @IsInt()
  @Min(10)
  @Max(1000)
  value: number;

  @IsBoolean()
  fasting: boolean;
}

export class CreateWeightDto extends CreateRecordDto {
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(500)
  value: number;
}

export class CreateSymptomDto extends CreateRecordDto {
  @Transform(trim)
  @IsString()
  @Length(1, 500)
  description: string;

  @IsInt()
  @Min(1)
  @Max(10)
  intensity: number;
}

export class CreateDoseDto extends CreateRecordDto {
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  medicationName: string;

  @ApiProperty({ enum: DOSE_STATUSES })
  @IsIn(DOSE_STATUSES)
  status: DoseStatus;
}
