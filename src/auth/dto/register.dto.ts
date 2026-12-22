import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsByteLength,
  IsEmail,
  IsIn,
  IsString,
  IsTimeZone,
  Length,
  MinLength,
} from 'class-validator';
import { normalizeEmail, normalizeTimeZone, trim } from '../../lib/transforms.js';
import { ROLES, type Role } from '../../users/user.schema.js';

export class RegisterDto {
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  name: string;

  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  // O bcrypt ignora o que passa de 72 bytes; acentos e emojis ocupam mais de um.
  @IsByteLength(0, 72)
  password: string;

  @IsIn(ROLES)
  role: Role;

  // O plugin do Swagger marcaria como obrigatório, por não ter `?`.
  @ApiProperty({ required: false })
  @Transform(normalizeTimeZone)
  @IsTimeZone()
  timezone: string = 'America/Sao_Paulo';
}
