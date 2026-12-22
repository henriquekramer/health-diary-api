import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse } from '@nestjs/swagger';
import {
  CreateBloodPressureDto,
  CreateDoseDto,
  CreateGlucoseDto,
  CreateSymptomDto,
  CreateWeightDto,
} from './dto/create-record.dto.js';
import {
  BloodPressureRecordDto,
  DoseRecordDto,
  GlucoseRecordDto,
  SymptomRecordDto,
  WeightRecordDto,
  type RecordDto,
  toRecordDto,
} from './dto/record.dto.js';
import { PatientAccessGuard } from './patient-access.guard.js';
import { RecordsService } from './records.service.js';

// Uma rota por tipo: cada uma valida o próprio corpo, e o tipo vem da rota, nunca do corpo.
@Controller('patients/:patientId/records')
@UseGuards(PatientAccessGuard)
export class RecordsController {
  constructor(private readonly records: RecordsService) {}

  @Post('blood-pressure')
  @ApiCreatedResponse({ type: BloodPressureRecordDto })
  async createBloodPressure(
    @Param('patientId') patientId: string,
    @Body() dto: CreateBloodPressureDto,
  ): Promise<RecordDto> {
    return toRecordDto(await this.records.create(patientId, { ...dto, type: 'blood-pressure' }));
  }

  @Post('glucose')
  @ApiCreatedResponse({ type: GlucoseRecordDto })
  async createGlucose(
    @Param('patientId') patientId: string,
    @Body() dto: CreateGlucoseDto,
  ): Promise<RecordDto> {
    return toRecordDto(await this.records.create(patientId, { ...dto, type: 'glucose' }));
  }

  @Post('weight')
  @ApiCreatedResponse({ type: WeightRecordDto })
  async createWeight(
    @Param('patientId') patientId: string,
    @Body() dto: CreateWeightDto,
  ): Promise<RecordDto> {
    return toRecordDto(await this.records.create(patientId, { ...dto, type: 'weight' }));
  }

  @Post('symptom')
  @ApiCreatedResponse({ type: SymptomRecordDto })
  async createSymptom(
    @Param('patientId') patientId: string,
    @Body() dto: CreateSymptomDto,
  ): Promise<RecordDto> {
    return toRecordDto(await this.records.create(patientId, { ...dto, type: 'symptom' }));
  }

  @Post('dose')
  @ApiCreatedResponse({ type: DoseRecordDto })
  async createDose(
    @Param('patientId') patientId: string,
    @Body() dto: CreateDoseDto,
  ): Promise<RecordDto> {
    return toRecordDto(await this.records.create(patientId, { ...dto, type: 'dose' }));
  }
}
