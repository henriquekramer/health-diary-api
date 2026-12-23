import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CaregiverCanRead } from '../care-links/caregiver-can-read.decorator.js';
import { PatientAccessGuard } from '../care-links/patient-access.guard.js';
import {
  CreateBloodPressureDto,
  CreateDoseDto,
  CreateGlucoseDto,
  CreateSymptomDto,
  CreateWeightDto,
} from './dto/create-record.dto.js';
import { ListRecordsQueryDto, RecordPageDto } from './dto/list-records.dto.js';
import {
  ANY_RECORD_SCHEMA,
  BloodPressureRecordDto,
  DoseRecordDto,
  GlucoseRecordDto,
  SymptomRecordDto,
  WeightRecordDto,
  type RecordDto,
  toRecordDto,
} from './dto/record.dto.js';
import { RecordParamsDto } from './dto/record-params.dto.js';
import { RecordsService } from './records.service.js';

// Criar tem uma rota por tipo: cada uma valida o próprio corpo, e o tipo vem da rota.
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

  @CaregiverCanRead()
  @Get()
  @ApiOkResponse({ type: RecordPageDto })
  async list(
    @Param('patientId') patientId: string,
    @Query() query: ListRecordsQueryDto,
  ): Promise<RecordPageDto> {
    const { records, total } = await this.records.list(patientId, query);
    return { records: records.map(toRecordDto), page: query.page, limit: query.limit, total };
  }

  @CaregiverCanRead()
  @Get(':id')
  @ApiOkResponse({ schema: ANY_RECORD_SCHEMA })
  async getOne(@Param() { patientId, id }: RecordParamsDto): Promise<RecordDto> {
    return toRecordDto(await this.records.getById(patientId, id));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param() { patientId, id }: RecordParamsDto): Promise<void> {
    await this.records.remove(patientId, id);
  }
}
