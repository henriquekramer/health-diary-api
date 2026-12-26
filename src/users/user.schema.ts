import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

export const ROLES = ['patient', 'caregiver'] as const;
export type Role = (typeof ROLES)[number];

/** Limites que dizem quando uma medição está fora da meta. Os padrões são só ilustrativos. */
@Schema({ _id: false })
export class Targets {
  @Prop({ required: true, default: 90 })
  lowSystolic: number;

  @Prop({ required: true, default: 140 })
  highSystolic: number;

  @Prop({ required: true, default: 60 })
  lowDiastolic: number;

  @Prop({ required: true, default: 90 })
  highDiastolic: number;

  @Prop({ required: true, default: 70 })
  lowGlucose: number;

  @Prop({ required: true, default: 130 })
  highFastingGlucose: number;

  @Prop({ required: true, default: 180 })
  highGlucose: number;
}

const TargetsSchema = SchemaFactory.createForClass(Targets);

@Schema({ timestamps: { createdAt: true, updatedAt: false } })
export class User {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true })
  email: string;

  // `select: false`: só vem do banco quando a consulta pede.
  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ required: true, type: String, enum: ROLES })
  role: Role;

  @Prop({ required: true })
  timezone: string;

  // Embutidas no usuário. Só pacientes têm metas.
  @Prop({ type: TargetsSchema })
  targets?: Targets;

  createdAt: Date;
}

export type UserDocument = HydratedDocument<User>;

export const UserSchema = SchemaFactory.createForClass(User);
