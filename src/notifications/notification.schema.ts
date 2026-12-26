import { Prop, Schema, SchemaFactory, Virtual } from '@nestjs/mongoose';
import { type HydratedDocument, SchemaTypes, type Types } from 'mongoose';
import { RECORD_TYPES, type RecordType } from '../records/record.schema.js';
import { User, type UserDocument } from '../users/user.schema.js';

/** Aviso de um registro fora da meta. Há um por pessoa avisada, porque cada uma lê no seu tempo. */
@Schema({ timestamps: { createdAt: true, updatedAt: false } })
export class Notification {
  /** Quem recebe. */
  @Prop({ required: true, type: SchemaTypes.ObjectId })
  userId: Types.ObjectId;

  /** De quem é o registro. */
  @Prop({ required: true, type: SchemaTypes.ObjectId })
  patientId: Types.ObjectId;

  // Só aponta para o registro, sem copiar o valor medido: para vê-lo, o acesso é conferido de novo.
  @Prop({ required: true, type: SchemaTypes.ObjectId })
  recordId: Types.ObjectId;

  @Prop({ required: true, type: String, enum: RECORD_TYPES })
  recordType: RecordType;

  /** Ausente até ser lido. */
  @Prop()
  readAt?: Date;

  // Não é gravado: só existe quando a consulta pede, com `populate('patient')`.
  @Virtual({
    options: { ref: User.name, localField: 'patientId', foreignField: '_id', justOne: true },
  })
  patient?: UserDocument | null;

  createdAt: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;

export const NotificationSchema = SchemaFactory.createForClass(Notification);
// Na ordem da lista: os de uma pessoa, do mais recente ao mais antigo.
NotificationSchema.index({ userId: 1, _id: -1 });
// Para achar os avisos de um registro.
NotificationSchema.index({ recordId: 1 });
