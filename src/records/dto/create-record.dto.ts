import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsString, Length, Max, Min, ValidateIf } from 'class-validator';
import { trim } from '../../lib/transforms.js';
import { IsPastDateTime } from '../../lib/validators.js';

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
export class CreateGlucoseDto extends CreateRecordDto {
  @IsInt()
  @Min(10)
  @Max(1000)
  value: number;

  @IsBoolean()
  fasting: boolean;
}
