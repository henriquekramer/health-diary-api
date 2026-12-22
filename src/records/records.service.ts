import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { nextDay, startOfDay } from '../lib/days.js';
import { UsersService } from '../users/users.service.js';
import type {
  CreateBloodPressureDto,
  CreateDoseDto,
  CreateGlucoseDto,
  CreateSymptomDto,
  CreateWeightDto,
} from './dto/create-record.dto.js';
import type { ListRecordsQueryDto } from './dto/list-records.dto.js';
import { type AnyRecord, HealthRecord, type RecordDocument } from './record.schema.js';

export type NewRecord =
  | ({ type: 'blood-pressure' } & CreateBloodPressureDto)
  | ({ type: 'glucose' } & CreateGlucoseDto)
  | ({ type: 'weight' } & CreateWeightDto)
  | ({ type: 'symptom' } & CreateSymptomDto)
  | ({ type: 'dose' } & CreateDoseDto);

@Injectable()
export class RecordsService {
  constructor(
    @InjectModel(HealthRecord.name) private readonly recordModel: Model<AnyRecord>,
    private readonly users: UsersService,
  ) {}

  /** O Mongoose escolhe o schema pelo `type` e converte o id e a data para os tipos do banco. */
  create(patientId: string, record: NewRecord): Promise<RecordDocument> {
    return this.recordModel.create({ ...record, patientId });
  }

  /** Uma página da linha do tempo e quantos registros existem ao todo com os mesmos filtros. */
  async list(
    patientId: string,
    { type, from, to, page, limit }: ListRecordsQueryDto,
  ): Promise<{ records: RecordDocument[]; total: number }> {
    const filter = {
      patientId,
      ...(type && { type }),
      ...((from || to) && { $expr: await this.withinDays(patientId, from, to) }),
    };

    const [records, total] = await Promise.all([
      this.recordModel
        .find(filter)
        // O `_id` desempata: sem ele, registros do mesmo instante poderiam se repetir entre páginas.
        .sort({ occurredAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      this.recordModel.countDocuments(filter),
    ]);
    return { records, total };
  }

  // Sempre `_id` e `patientId` juntos: só pelo `_id`, viria também o registro de outro paciente.
  async getById(patientId: string, id: string): Promise<RecordDocument> {
    const record = await this.recordModel.findOne({ _id: id, patientId });
    if (!record) throw new NotFoundException('Registro não encontrado.');
    return record;
  }

  async remove(patientId: string, id: string): Promise<void> {
    const { deletedCount } = await this.recordModel.deleteOne({ _id: id, patientId });
    if (deletedCount === 0) throw new NotFoundException('Registro não encontrado.');
  }

  /** Condição do período. O fim é o começo do dia seguinte, excluído, para pegar o último dia todo. */
  private async withinDays(patientId: string, from?: string, to?: string) {
    const { timezone } = await this.users.getById(patientId);

    return {
      $and: [
        ...(from ? [{ $gte: ['$occurredAt', startOfDay(from, timezone)] }] : []),
        ...(to ? [{ $lt: ['$occurredAt', startOfDay(nextDay(to), timezone)] }] : []),
      ],
    };
  }
}
