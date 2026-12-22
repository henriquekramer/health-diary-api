import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { normalizeEmail } from '../../lib/transforms.js';
import { UserDto } from '../../users/dto/user.dto.js';

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail()
  email: string;

  // Sem as regras do cadastro: aqui só importa se a senha confere.
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class LoginResponseDto {
  token: string;
  user: UserDto;
}
