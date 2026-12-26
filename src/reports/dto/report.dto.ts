import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { AVERAGE_TYPES, type AverageType } from './report-query.dto.js';

/** O período usado no relatório, já com os dias que não foram enviados. */
export class ReportPeriodDto {
  from: string;
  to: string;
}

export class AdherenceDto extends ReportPeriodDto {
  taken: number;
  skipped: number;

  /** De 0 a 100. Nulo quando não há doses registradas. */
  @ApiProperty({ type: Number, nullable: true })
  percentage: number | null;
}

/** Quantas medições de cada tipo ficaram fora da meta no dia. */
export class OutOfRangeDayDto {
  @ApiProperty({ format: 'date' })
  day: string;

  bloodPressure: number;
  glucose: number;
}

export class OutOfRangeDto extends ReportPeriodDto {
  /** Só os dias com alguma medição fora da meta, do mais antigo ao mais recente. */
  days: OutOfRangeDayDto[];
}

class WeekDto {
  /** A segunda-feira da semana. Pode cair antes do começo do período. */
  @ApiProperty({ format: 'date' })
  weekStart: string;
}

export class WeightWeekDto extends WeekDto {
  average: number;
  count: number;
}

export class BloodPressureWeekDto extends WeekDto {
  systolic: number;
  diastolic: number;
  count: number;
}

export class AverageDto {
  average: number;
  count: number;
}

/** Em jejum e fora dele têm metas diferentes; por isso, médias separadas. Nulo quando não houve medição. */
export class GlucoseWeekDto extends WeekDto {
  @ApiProperty({ type: AverageDto, nullable: true })
  fasting: AverageDto | null;

  @ApiProperty({ type: AverageDto, nullable: true })
  nonFasting: AverageDto | null;
}

export type AnyWeekDto = WeightWeekDto | BloodPressureWeekDto | GlucoseWeekDto;

const WEEK_DTOS = [WeightWeekDto, BloodPressureWeekDto, GlucoseWeekDto];

// Como o tipo `AnyWeekDto` não existe em execução, os três formatos são declarados ao Swagger à mão.
@ApiExtraModels(...WEEK_DTOS)
export class WeeklyAveragesDto extends ReportPeriodDto {
  @ApiProperty({ enum: AVERAGE_TYPES })
  type: AverageType;

  /** Só as semanas com registros, da mais antiga à mais recente. */
  @ApiProperty({
    type: 'array',
    items: { oneOf: WEEK_DTOS.map((dto) => ({ $ref: getSchemaPath(dto) })) },
  })
  weeks: AnyWeekDto[];
}
