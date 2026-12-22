import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { CreateGlucoseDto } from './dto/create-record.dto.js';
import { type AnyRecord, HealthRecord, type RecordDocument } from './record.schema.js';

export type NewRecord = { type: 'glucose' } & CreateGlucoseDto;

@Injectable()
export class RecordsService {
  constructor(@InjectModel(HealthRecord.name) private readonly recordModel: Model<AnyRecord>) {}

  /** O Mongoose escolhe o schema pelo `type` e converte o id e a data para os tipos do banco. */
  create(patientId: string, record: NewRecord): Promise<RecordDocument> {
    return this.recordModel.create({ ...record, patientId });
  }
}
