import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './create-test-app.js';

describe('Documentação (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /docs abre a página do Swagger', () =>
    request(app.getHttpServer()).get('/docs').expect(200).expect('Content-Type', /html/));

  it('GET /docs-json descreve as rotas da API', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);

    expect(res.body.info.title).toBe('Health Diary API');
    expect(res.body.paths).toHaveProperty('/health');
  });

  it('exige token por padrão e abre só as rotas públicas', async () => {
    const { body } = await request(app.getHttpServer()).get('/docs-json').expect(200);

    expect(body.components.securitySchemes.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
    expect(body.security).toEqual([{ bearer: [] }]);
    expect(body.paths['/users/me'].get).not.toHaveProperty('security');
    expect(body.paths['/health'].get.security).toEqual([]);
    expect(body.paths['/auth/login'].post.security).toEqual([]);
  });
});
