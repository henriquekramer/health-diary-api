import { Body, Controller, type INestApplication, Post } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsEmail, IsInt, ValidateNested } from 'class-validator';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Public } from '../src/auth/public.decorator.js';
import type { ErrorDetail } from '../src/errors/error-response.js';
import { createTestApp } from './create-test-app.js';

class KidDto {
  @IsInt()
  n: number;
}

class ProbeDto {
  @IsEmail()
  email: string;

  @ValidateNested()
  @Type(() => KidDto)
  kid: KidDto;
}

@Controller('probe')
class ProbeController {
  @Public()
  @Post()
  echo(@Body() dto: ProbeDto) {
    return dto;
  }
}

describe('Validação (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [ProbeController] });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('responde 400 com o caminho de cada campo inválido', async () => {
    const res = await request(app.getHttpServer())
      .post('/probe')
      .send({ email: 'x', kid: { n: 'a' } })
      .expect(400);

    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message: 'Dados inválidos.' });
    expect(res.body.error.details.map((detail: ErrorDetail) => detail.path)).toEqual([
      'email',
      'kid.n',
    ]);
  });

  it('descarta campos que o DTO não declara', async () => {
    const res = await request(app.getHttpServer())
      .post('/probe')
      .send({ email: 'a@b.co', kid: { n: 1 }, role: 'admin' })
      .expect(201);

    expect(res.body).toEqual({ email: 'a@b.co', kid: { n: 1 } });
  });

  it('responde 400 quando o corpo não é enviado', async () => {
    const res = await request(app.getHttpServer()).post('/probe').expect(400);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
