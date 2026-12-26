import { ApiProperty } from '@nestjs/swagger';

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
