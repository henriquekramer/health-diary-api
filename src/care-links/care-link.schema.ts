import { Prop, Schema, SchemaFactory, Virtual } from '@nestjs/mongoose';
import { type HydratedDocument, SchemaTypes, type Types } from 'mongoose';
import { User, type UserDocument } from '../users/user.schema.js';

export const CARE_LINK_STATUSES = ['pending', 'accepted', 'declined', 'revoked'] as const;
export type CareLinkStatus = (typeof CARE_LINK_STATUSES)[number];

/** Convite de um paciente a um cuidador. Aceito, passa a ser o vínculo entre os dois. */
@Schema({ collection: 'care_links', timestamps: { createdAt: true, updatedAt: false } })
export class CareLink {
  @Prop({ required: true, type: SchemaTypes.ObjectId })
  patientId: Types.ObjectId;

  // O e-mail, e não o id: o convite pode vir antes de o cuidador ter conta.
  @Prop({ required: true })
  caregiverEmail: string;

  @Prop({ required: true, type: String, enum: CARE_LINK_STATUSES, default: 'pending' })
  status: CareLinkStatus;

  // Não é gravado: só existe quando a consulta pede, com `populate('patient')`.
  @Virtual({
    options: { ref: User.name, localField: 'patientId', foreignField: '_id', justOne: true },
  })
  patient?: UserDocument | null;

  createdAt: Date;
}

export type CareLinkDocument = HydratedDocument<CareLink>;

export const CareLinkSchema = SchemaFactory.createForClass(CareLink);
// Um vínculo ativo por par. Os encerrados ficam fora do índice, e dá para convidar de novo.
CareLinkSchema.index(
  { patientId: 1, caregiverEmail: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['pending', 'accepted'] } } },
);
// Para as listas do paciente e do cuidador.
CareLinkSchema.index({ patientId: 1, _id: -1 });
CareLinkSchema.index({ caregiverEmail: 1, _id: -1 });
