import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, SchemaTypes, type Types } from 'mongoose';

export const RECORD_TYPES = ['blood-pressure', 'glucose', 'weight', 'symptom', 'dose'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export const DOSE_STATUSES = ['taken', 'skipped'] as const;
export type DoseStatus = (typeof DOSE_STATUSES)[number];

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
// Na ordem da linha do tempo: o banco lê só os registros da página, sem ordenar todos.
HealthRecordSchema.index({ patientId: 1, occurredAt: -1, _id: -1 });

@Schema()
export class BloodPressure {
  @Prop({ required: true })
  systolic: number;

  @Prop({ required: true })
  diastolic: number;
}

export const BloodPressureSchema = SchemaFactory.createForClass(BloodPressure);

@Schema()
export class Glucose {
  @Prop({ required: true })
  value: number;

  @Prop({ required: true })
  fasting: boolean;
}

export const GlucoseSchema = SchemaFactory.createForClass(Glucose);

@Schema()
export class Weight {
  @Prop({ required: true })
  value: number;
}

export const WeightSchema = SchemaFactory.createForClass(Weight);

@Schema()
export class Symptom {
  @Prop({ required: true })
  description: string;

  @Prop({ required: true })
  intensity: number;
}

export const SymptomSchema = SchemaFactory.createForClass(Symptom);

@Schema()
export class Dose {
  @Prop({ required: true })
  medicationName: string;

  @Prop({ required: true, type: String, enum: DOSE_STATUSES })
  status: DoseStatus;
}

export const DoseSchema = SchemaFactory.createForClass(Dose);

/** Um registro completo: os campos comuns mais os do seu tipo. */
export type AnyRecord = HealthRecord &
  (
    | ({ type: 'blood-pressure' } & BloodPressure)
    | ({ type: 'glucose' } & Glucose)
    | ({ type: 'weight' } & Weight)
    | ({ type: 'symptom' } & Symptom)
    | ({ type: 'dose' } & Dose)
  );

export type RecordDocument = HydratedDocument<AnyRecord>;
