import { ApiProperty } from '@nestjs/swagger';
import { ROLES, type Role, type Targets, type UserDocument } from '../user.schema.js';

export class TargetsDto {
  lowSystolic: number;
  highSystolic: number;
  lowDiastolic: number;
  highDiastolic: number;
  lowGlucose: number;
  highFastingGlucose: number;
  highGlucose: number;
}

export class UserDto {
  id: string;
  name: string;
  email: string;

  @ApiProperty({ enum: ROLES })
  role: Role;

  timezone: string;
  targets?: TargetsDto;
  createdAt: Date;
}

/** Monta a resposta campo a campo: o que não está aqui, como o hash da senha, não sai da API. */
export function toUserDto(user: UserDocument): UserDto {
  const { targets } = user;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    timezone: user.timezone,
    ...(targets && { targets: toTargetsDto(targets) }),
    createdAt: user.createdAt,
  };
}

export function toTargetsDto(targets: Targets): TargetsDto {
  return {
    lowSystolic: targets.lowSystolic,
    highSystolic: targets.highSystolic,
    lowDiastolic: targets.lowDiastolic,
    highDiastolic: targets.highDiastolic,
    lowGlucose: targets.lowGlucose,
    highFastingGlucose: targets.highFastingGlucose,
    highGlucose: targets.highGlucose,
  };
}
