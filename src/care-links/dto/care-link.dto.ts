import { ApiProperty } from '@nestjs/swagger';
import { TargetsDto, toTargetsDto } from '../../users/dto/user.dto.js';
import type { UserDocument } from '../../users/user.schema.js';
import {
  CARE_LINK_STATUSES,
  type CareLinkDocument,
  type CareLinkStatus,
} from '../care-link.schema.js';

export class CareLinkPatientDto {
  id: string;
  name: string;

  /** O fuso e as metas só aparecem enquanto o vínculo está aceito. */
  timezone?: string;
  targets?: TargetsDto;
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
  const { patient, status } = link;

  return {
    id: link.id,
    caregiverEmail: link.caregiverEmail,
    status,
    createdAt: link.createdAt,
    ...(patient && { patient: toPatientDto(patient, status) }),
  };
}

function toPatientDto(patient: UserDocument, status: CareLinkStatus): CareLinkPatientDto {
  const { id, name, timezone, targets } = patient;
  if (status !== 'accepted') return { id, name };

  return { id, name, timezone, ...(targets && { targets: toTargetsDto(targets) }) };
}
