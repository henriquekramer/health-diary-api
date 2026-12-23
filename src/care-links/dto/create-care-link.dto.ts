import { Transform } from 'class-transformer';
import { IsEmail } from 'class-validator';
import { normalizeEmail } from '../../lib/transforms.js';

export class CreateCareLinkDto {
  // Como no cadastro: é por este e-mail que o cuidador encontra o convite.
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;
}
