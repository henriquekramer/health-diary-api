import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { PeriodQueryDto } from '../../lib/period-query.dto.js';

/** Os tipos de registro com valores que fazem sentido numa média. */
export const AVERAGE_TYPES = ['weight', 'blood-pressure', 'glucose'] as const;
export type AverageType = (typeof AVERAGE_TYPES)[number];

export class WeeklyAveragesQueryDto extends PeriodQueryDto {
  @ApiProperty({ enum: AVERAGE_TYPES })
  @IsIn(AVERAGE_TYPES)
  type: AverageType;
}
