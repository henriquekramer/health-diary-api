import { ApiProperty } from '@nestjs/swagger';
import { RECORD_TYPES, type RecordType } from '../../records/record.schema.js';
import type { NotificationDocument } from '../notification.schema.js';

export class NotificationPatientDto {
  id: string;
  name: string;
}

export class NotificationDto {
  id: string;
  patient: NotificationPatientDto;

  /** O registro fora da meta. O valor medido fica só nele. */
  recordId: string;

  @ApiProperty({ enum: RECORD_TYPES })
  recordType: RecordType;

  createdAt: Date;

  /** Nulo enquanto não foi lido. */
  @ApiProperty({ type: Date, nullable: true })
  readAt: Date | null;
}

export class NotificationPageDto {
  notifications: NotificationDto[];
  page: number;
  limit: number;

  /** Todos os avisos que passam pelo filtro, não só os desta página. */
  total: number;
}

/** Espera o aviso com o paciente carregado (`populate`). Contas não são apagadas, então ele existe. */
export function toNotificationDto(notification: NotificationDocument): NotificationDto {
  const { id, patient, recordId, recordType, createdAt, readAt } = notification;

  return {
    id,
    patient: { id: patient!.id, name: patient!.name },
    recordId: recordId.toString(),
    recordType,
    createdAt,
    readAt: readAt ?? null,
  };
}
