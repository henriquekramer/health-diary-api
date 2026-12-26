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
