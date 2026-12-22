import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { CreateGlucoseDto } from './dto/create-record.dto.js';
import { GlucoseRecordDto, toRecordDto } from './dto/record.dto.js';
import { PatientAccessGuard } from './patient-access.guard.js';
import { RecordsService } from './records.service.js';

@Controller('patients/:patientId/records')
@UseGuards(PatientAccessGuard)
export class RecordsController {
  constructor(private readonly records: RecordsService) {}

  @Post('glucose')
  async createGlucose(
    @Param('patientId') patientId: string,
    @Body() dto: CreateGlucoseDto,
  ): Promise<GlucoseRecordDto> {
    return toRecordDto(await this.records.create(patientId, { ...dto, type: 'glucose' }));
  }
}
