import { Controller, Get, type INestApplication } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type Connection, Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Public } from '../src/auth/public.decorator.js';
import { createTestApp } from './create-test-app.js';

@Controller('probe')
class ProbeController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Public()
  @Get('unexpected')
  unexpected() {
    throw new Error('senha do banco');
  }

  @Public()
  @Get('duplicate')
  async duplicate() {
    // Todo `_id` é único, então repetir o mesmo valor já provoca o erro.
    const _id = new Types.ObjectId();
    await this.connection.collection('probe').insertMany([{ _id }, { _id }]);
  }
}

describe('Formato de erro (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [ProbeController] });
    app.useLogger(false);
  });

  afterAll(async () => {
    await app?.get(ProbeController)['connection'].dropCollection('probe');
    await app?.close();
  });

  it('rota inexistente', () =>
    request(app.getHttpServer())
      .get('/nao-existe')
      .expect(404)
      .expect({ error: { code: 'NOT_FOUND', message: 'Rota não encontrada.' } }));

  it('JSON malformado', () =>
    request(app.getHttpServer())
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{"a":')
      .expect(400)
      .expect({
        error: { code: 'INVALID_JSON', message: 'Corpo da requisição não é um JSON válido.' },
      }));

  it('corpo grande demais', () =>
    request(app.getHttpServer())
      .post('/health')
      .send({ text: 'x'.repeat(200_000) })
      .expect(413)
      .expect({
        error: { code: 'PAYLOAD_TOO_LARGE', message: 'Corpo da requisição é grande demais.' },
      }));

  it('chave duplicada no banco', () =>
    request(app.getHttpServer())
      .get('/probe/duplicate')
      .expect(409)
      .expect({ error: { code: 'CONFLICT', message: 'Registro já existe.' } }));

  it('erro inesperado não expõe detalhes', () =>
    request(app.getHttpServer())
      .get('/probe/unexpected')
      .expect(500)
      .expect({ error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' } }));
});
