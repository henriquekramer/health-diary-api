import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcrypt';
import type { Env } from '../env.js';
import { isDuplicateKey } from '../errors/error-response.js';
import { toUserDto, type UserDto } from '../users/dto/user.dto.js';
import { UsersService } from '../users/users.service.js';
import type { RegisterDto } from './dto/register.dto.js';

@Injectable()
export class AuthService {
  private readonly bcryptCost: number;

  constructor(
    private readonly users: UsersService,
    config: ConfigService<Env, true>,
  ) {
    // Custo baixo nos testes, só para não deixá-los lentos.
    this.bcryptCost = config.get('NODE_ENV', { infer: true }) === 'test' ? 4 : 10;
  }

  async register({ password, ...data }: RegisterDto): Promise<UserDto> {
    const passwordHash = await bcrypt.hash(password, this.bcryptCost);

    try {
      return toUserDto(await this.users.create({ ...data, passwordHash }));
    } catch (error) {
      // O índice único decide. Consultar antes deixaria passar dois cadastros simultâneos.
      if (isDuplicateKey(error)) throw new ConflictException('E-mail já cadastrado.');
      throw error;
    }
  }
}
