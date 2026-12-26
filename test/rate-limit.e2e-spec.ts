import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const LIMIT = 10;
const WRONG = { email: 'ninguem@example.com', password: 'senha-errada' };

describe('Limite de tentativas (e2e)', () => {
  let app: INestApplication<App>;

  // A contagem fica na memória da aplicação: cada teste sobe a sua, começando do zero.
  async function start(trustProxyHops = 0) {
    app = await createTestApp({ limitAttempts: true, trustProxyHops });
    await resetDatabase(app);
  }

  afterEach(async () => {
    await app?.close();
  });

  function login(body: object = WRONG, forwardedFor?: string) {
    const req = request(app.getHttpServer()).post('/auth/login');
    if (forwardedFor) req.set('X-Forwarded-For', forwardedFor);
    return req.send(body);
  }

  /** Gasta todas as tentativas permitidas. */
  async function useUpLogin(forwardedFor?: string) {
    for (let i = 0; i < LIMIT; i++) await login(WRONG, forwardedFor).expect(401);
  }

  it('bloqueia o login depois de 10 tentativas, mesmo com a senha certa', async () => {
    await start();
    const { user } = await createUser(app); // já faz um login
    for (let i = 1; i < LIMIT; i++) await login().expect(401);

    const res = await login({ email: user.email, password: 'senha-segura' }).expect(429);

    expect(res.body).toEqual({
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Muitas tentativas. Tente de novo mais tarde.',
      },
    });
    const retryAfter = Number(res.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(15 * 60);
  });

  it('conta o cadastro separado do login, também até 10', async () => {
    await start();
    await useUpLogin();
    await login().expect(429);

    // Corpo inválido também conta: o guard roda antes da validação.
    for (let i = 0; i < LIMIT; i++) {
      await request(app.getHttpServer()).post('/auth/register').send({}).expect(400);
    }
    await request(app.getHttpServer()).post('/auth/register').send({}).expect(429);
  });

  it('não limita as outras rotas', async () => {
    await start();
    const { token } = await createUser(app);

    for (let i = 0; i <= LIMIT; i++) {
      await request(app.getHttpServer()).get('/health').expect(200);
      await request(app.getHttpServer())
        .get('/users/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    }
  });

  it('atrás de um proxy, conta por IP e não se deixa enganar por um IP forjado', async () => {
    await start(1);
    await useUpLogin('203.0.113.1');

    await login(WRONG, '203.0.113.1').expect(429);
    await login(WRONG, '203.0.113.2').expect(401);
    // O proxy acrescenta o IP real no fim; o que vem antes foi escrito por quem chamou.
    await login(WRONG, '198.51.100.9, 203.0.113.1').expect(429);
  });

  it('sem proxy, ignora o X-Forwarded-For', async () => {
    await start(0);
    await useUpLogin('203.0.113.1');

    await login(WRONG, '203.0.113.2').expect(429);
  });
});
