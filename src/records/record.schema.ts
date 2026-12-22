import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, SchemaTypes, type Types } from 'mongoose';

export const RECORD_TYPES = ['glucose'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

/** O que todo registro tem. O campo `type` diz qual dos schemas abaixo completa o documento. */
@Schema({
  collection: 'records',
  discriminatorKey: 'type',
  timestamps: { createdAt: true, updatedAt: false },
})
export class HealthRecord {
  // `SchemaTypes`, e não `Types`: com o segundo, o id seria gravado como texto, sem conversão.
  @Prop({ required: true, type: SchemaTypes.ObjectId })
  patientId: Types.ObjectId;

  @Prop({ required: true, type: String, enum: RECORD_TYPES })
  type: RecordType;

  @Prop({ required: true })
  occurredAt: Date;

  @Prop()
  notes?: string;

  createdAt: Date;
}

export const HealthRecordSchema = SchemaFactory.createForClass(HealthRecord);
HealthRecordSchema.index({ patientId: 1, occurredAt: -1 });

@Schema()
export class Glucose {
  @Prop({ required: true })
  value: number;

  @Prop({ required: true })
  fasting: boolean;
}

export const GlucoseSchema = SchemaFactory.createForClass(Glucose);

/** Um registro completo: os campos comuns mais os do seu tipo. */
export type AnyRecord = HealthRecord & { type: 'glucose' } & Glucose;

export type RecordDocument = HydratedDocument<AnyRecord>;
