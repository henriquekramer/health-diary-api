import type { INestApplication } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { captureSentry } from './capture-sentry.js';

const secrets = {
  name: 'Nome Secreto',
  email: 'email-secreto@example.com',
  password: 'senha-secreta',
};

type Span = { name: string; trace_id: string; attributes: Record<string, { value: unknown }> };

describe('Tempos no Sentry (e2e)', () => {
  let sent: string[];
  let app: INestApplication<App>;
  let ana: LoginResponseDto;

  beforeAll(async () => {
    sent = captureSentry();
    const { createTestApp } = await import('./create-test-app.js');
    const { createUser } = await import('./create-user.js');
    const { resetDatabase } = await import('./reset-database.js');

    app = await createTestApp();
    await resetDatabase(app);
    ana = await createUser(app, secrets);
  });

  beforeEach(async () => {
    await Sentry.flush();
    sent.length = 0;
  });

  afterAll(async () => {
    await Sentry.close();
    await app?.close();
  });

  function createPressure() {
    return request(app.getHttpServer())
      .post(`/patients/${ana.user.id}/records/blood-pressure?busca=busca-secreta`)
      .set('Authorization', `Bearer ${ana.token}`)
      .set('Cookie', 'sessao=cookie-secreto')
      .send({
        occurredAt: '2026-01-10T12:00:00Z',
        systolic: 151,
        diastolic: 97,
        notes: 'nota-secreta',
      });
  }

  /** Cada etapa medida: a requisição, a rota e as consultas ao banco. */
  async function sentSpans(): Promise<Span[]> {
    await Sentry.flush();
    return sent.flatMap((envelope) => JSON.parse(envelope.split('\n')[2]!).items ?? []);
  }

  it('mede a requisição e as consultas dela ao banco', async () => {
    await createPressure().expect(201);

    const spans = await sentSpans();
    const names = spans.map(({ name }) => name);
    expect(names).toContain('POST /patients/:patientId/records/blood-pressure');
    expect(names).toContain('save records');
    expect(names).toContain('insertMany notifications');
    expect(new Set(spans.map((span) => span.trace_id)).size).toBe(1);
  });

  it('não envia dados pessoais, credenciais, medições nem ids', async () => {
    await createPressure().expect(201);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: secrets.email, password: secrets.password })
      .expect(200);
    await request(app.getHttpServer()).get(`/nao-existe/${ana.user.id}`).expect(404);

    expect(await sentSpans()).not.toEqual([]);
    const output = sent.join('');
    const forbidden = [
      ...Object.values(secrets),
      ana.token,
      ana.user.id,
      'busca-secreta',
      'cookie-secreto',
      'nota-secreta',
    ];
    for (const secret of forbidden) expect(output).not.toContain(secret);
  });

  it('envia o formato das consultas ao banco, sem os valores', async () => {
    await createPressure().expect(201);
    await request(app.getHttpServer())
      .get(`/patients/${ana.user.id}/reports/weekly-averages?type=blood-pressure`)
      .set('Authorization', `Bearer ${ana.token}`)
      .expect(200);

    const queries = (await sentSpans()).flatMap(
      ({ attributes }) => (attributes['db.query.text']?.value as string | undefined) ?? [],
    );
    expect(queries.join()).toContain('"diastolic":{"$gte":"?"}');
    expect(queries.join()).toContain('$match');
    // Todo valor sai como "?": nenhum número, texto, true, false ou null depois de ":", "[" ou ",".
    for (const query of queries)
      expect(query.replaceAll('"?"', '')).not.toMatch(/:("|\d|true|false|null)/);
  });

  it('não mede /health nem os middlewares', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    expect(await sentSpans()).toEqual([]);

    await request(app.getHttpServer()).get('/notifications').expect(401);
    const operations = (await sentSpans()).map(({ attributes }) => attributes['sentry.op']?.value);
    expect(operations).toContain('http.server');
    expect(operations).not.toContain('middleware');
  });
});
