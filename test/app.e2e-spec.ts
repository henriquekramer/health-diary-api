import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './create-test-app.js';

describe('App (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('conecta ao banco de teste', () => {
    const connection = app.get<Connection>(getConnectionToken());

    expect(connection.readyState).toBe(1);
    expect(connection.name).toBe('health-diary-test');
  });

  it('GET /health responde ok', () =>
    request(app.getHttpServer()).get('/health').expect(200).expect({ status: 'ok' }));

  it('rota inexistente responde 404', () =>
    request(app.getHttpServer()).get('/nao-existe').expect(404));
});
