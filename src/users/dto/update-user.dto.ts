import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsObject,
  IsString,
  IsTimeZone,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { normalizeTimeZone, trim } from '../../lib/transforms.js';

// Sem esta opção, o PartialType deixaria `null` passar sem validar.
const REJECT_NULL = { skipNullProperties: false };

// As faixas não se cruzam: a meta alta fica sempre acima da baixa, e a sistólica, da diastólica.
class TargetFields {
  @IsInt()
  @Min(70)
  @Max(109)
  lowSystolic: number;

  @IsInt()
  @Min(110)
  @Max(250)
  highSystolic: number;

  @IsInt()
  @Min(30)
  @Max(69)
  lowDiastolic: number;

  @IsInt()
  @Min(70)
  @Max(109)
  highDiastolic: number;

  @IsInt()
  @Min(40)
  @Max(99)
  lowGlucose: number;

  @IsInt()
  @Min(100)
  @Max(300)
  highFastingGlucose: number;

  @IsInt()
  @Min(100)
  @Max(400)
  highGlucose: number;
}

export class UpdateTargetsDto extends PartialType(TargetFields, REJECT_NULL) {}

class ProfileFields {
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  name: string;

  @Transform(normalizeTimeZone)
  @IsTimeZone()
  timezone: string;

  // O ValidateNested sozinho aceitaria uma lista.
  @IsObject()
  @ValidateNested()
  @Type(() => UpdateTargetsDto)
  targets: UpdateTargetsDto;
}

export class UpdateUserDto extends PartialType(ProfileFields, REJECT_NULL) {}
