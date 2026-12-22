import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import type { RegisterDto } from '../src/auth/dto/register.dto.js';

/** Cadastra um usuário pela API e devolve os dados dele com um token pronto para usar. */
export async function createUser(
  app: INestApplication<App>,
  overrides: Partial<RegisterDto> = {},
): Promise<LoginResponseDto> {
  const data = {
    name: 'Ana Souza',
    email: `${randomUUID()}@example.com`,
    password: 'senha-segura',
    role: 'patient',
    ...overrides,
  };
  const server = app.getHttpServer();

  await request(server).post('/auth/register').send(data).expect(201);
  const { email, password } = data;
  const res = await request(server).post('/auth/login').send({ email, password }).expect(200);

  return res.body;
}
