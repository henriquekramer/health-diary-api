import { ApiProperty } from '@nestjs/swagger';
import {
  CARE_LINK_STATUSES,
  type CareLinkDocument,
  type CareLinkStatus,
} from '../care-link.schema.js';

export class CareLinkPatientDto {
  id: string;
  name: string;
}

export class CareLinkDto {
  id: string;
  caregiverEmail: string;

  @ApiProperty({ enum: CARE_LINK_STATUSES })
  status: CareLinkStatus;

  createdAt: Date;

  /** Só na resposta ao cuidador. */
  patient?: CareLinkPatientDto;
}

export function toCareLinkDto(link: CareLinkDocument): CareLinkDto {
  const { patient } = link;

  return {
    id: link.id,
    caregiverEmail: link.caregiverEmail,
    status: link.status,
    createdAt: link.createdAt,
    ...(patient && { patient: { id: patient.id, name: patient.name } }),
  };
}
