import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import type { Env } from '../env.js';
import { isDuplicateKey } from '../errors/error-response.js';
import { toUserDto, type UserDto } from '../users/dto/user.dto.js';
import type { Role } from '../users/user.schema.js';
import { UsersService } from '../users/users.service.js';
import type { LoginDto, LoginResponseDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';

/** Conteúdo do token. O papel pode ir junto porque nunca muda. */
export type TokenPayload = { sub: string; role: Role };

@Injectable()
export class AuthService {
  private readonly bcryptCost: number;
  private readonly dummyHash: string;

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    config: ConfigService<Env, true>,
  ) {
    // Custo baixo nos testes, só para não deixá-los lentos.
    this.bcryptCost = config.get('NODE_ENV', { infer: true }) === 'test' ? 4 : 10;
    this.dummyHash = bcrypt.hashSync('senha-de-ninguem', this.bcryptCost);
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

  async login({ email, password }: LoginDto): Promise<LoginResponseDto> {
    const user = await this.users.findByEmailWithPassword(email);

    // Compara mesmo sem usuário, para o tempo de resposta não revelar quem tem conta.
    const matches = await bcrypt.compare(password, user?.passwordHash ?? this.dummyHash);
    if (!user || !matches) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'E-mail ou senha inválidos.',
      });
    }

    const payload: TokenPayload = { sub: user.id, role: user.role };
    return { token: await this.jwt.signAsync(payload), user: toUserDto(user) };
  }
}
