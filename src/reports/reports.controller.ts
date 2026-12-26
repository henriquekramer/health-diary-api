import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { CaregiverCanRead } from '../care-links/caregiver-can-read.decorator.js';
import { PatientAccessGuard } from '../care-links/patient-access.guard.js';
import { PeriodQueryDto } from '../lib/period-query.dto.js';
import { WeeklyAveragesQueryDto } from './dto/report-query.dto.js';
import { AdherenceDto, OutOfRangeDto, WeeklyAveragesDto } from './dto/report.dto.js';
import { ReportsService } from './reports.service.js';

@Controller('patients/:patientId/reports')
@UseGuards(PatientAccessGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @CaregiverCanRead()
  @Get('adherence')
  adherence(
    @Param('patientId') patientId: string,
    @Query() query: PeriodQueryDto,
  ): Promise<AdherenceDto> {
    return this.reports.adherence(patientId, query);
  }

  @CaregiverCanRead()
  @Get('out-of-range')
  outOfRange(
    @Param('patientId') patientId: string,
    @Query() query: PeriodQueryDto,
  ): Promise<OutOfRangeDto> {
    return this.reports.outOfRange(patientId, query);
  }

  @CaregiverCanRead()
  @Get('weekly-averages')
  @ApiOkResponse({ type: WeeklyAveragesDto })
  weeklyAverages(
    @Param('patientId') patientId: string,
    @Query() query: WeeklyAveragesQueryDto,
  ): Promise<WeeklyAveragesDto> {
    return this.reports.weeklyAverages(patientId, query);
  }
}
