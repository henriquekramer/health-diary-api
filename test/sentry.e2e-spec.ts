import type { INestApplication } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import type { NotificationsService } from '../src/notifications/notifications.service.js';
import type { RecordsService } from '../src/records/records.service.js';
import { captureSentry } from './capture-sentry.js';

const secrets = {
  name: 'Nome Secreto',
  email: 'email-secreto@example.com',
  password: 'senha-secreta',
};

describe('Erros no Sentry (e2e)', () => {
  let sent: string[];
  let app: INestApplication<App>;
  let ana: LoginResponseDto;
  let records: RecordsService;
  let notifications: NotificationsService;

  beforeAll(async () => {
    sent = captureSentry();
    const { createTestApp } = await import('./create-test-app.js');
    const { createUser } = await import('./create-user.js');
    const { resetDatabase } = await import('./reset-database.js');
    const { RecordsService } = await import('../src/records/records.service.js');
    const { NotificationsService } = await import('../src/notifications/notifications.service.js');

    app = await createTestApp({ logs: [] });
    records = app.get(RecordsService);
    notifications = app.get(NotificationsService);
    await resetDatabase(app);
    ana = await createUser(app, secrets);
  });

  beforeEach(async () => {
    await Sentry.flush();
    sent.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  /** Cada envio tem cabeçalho, tipo e conteúdo, um por linha. Os tempos das rotas também são enviados. */
  async function sentEvents() {
    await Sentry.flush();
    return sent
      .map((envelope) => envelope.split('\n').map((line) => JSON.parse(line || 'null')))
      .filter(([, item]) => item.type === 'event')
      .map(([, , event]) => event);
  }

  it('envia o erro interno com o id da requisição', async () => {
    vi.spyOn(records, 'create').mockRejectedValue(new TypeError('falha ao gravar'));

    const res = await createPressure().expect(500);

    const events = await sentEvents();
    expect(events).toHaveLength(1);
    expect(events[0].tags).toEqual({ requestId: res.headers['x-request-id'] });
    expect(events[0].exception.values).toMatchObject([
      { type: 'TypeError', value: 'falha ao gravar' },
    ]);
    // A rota, e não o caminho com o id do paciente.
    expect(events[0].transaction).toBe('POST /patients/:patientId/records/blood-pressure');
    expect(events[0].exception.values[0].stacktrace.frames.length).toBeGreaterThan(0);
  });

  it('envia também a falha de um aviso, que não aparece na resposta', async () => {
    vi.spyOn(notifications, 'notifyIfOutOfTarget').mockRejectedValue(
      new TypeError('falha no aviso'),
    );

    const res = await createPressure().expect(201);

    expect(await sentEvents()).toMatchObject([
      {
        tags: { requestId: res.headers['x-request-id'] },
        exception: { values: [{ type: 'TypeError', value: 'falha no aviso' }] },
      },
    ]);
  });

  it('não envia dados pessoais, credenciais nem medições', async () => {
    vi.spyOn(records, 'create').mockRejectedValue(new TypeError('falha ao gravar'));

    await createPressure().expect(500);

    expect(await sentEvents()).toHaveLength(1);
    const output = sent.join('');
    const forbidden = [
      ...Object.values(secrets),
      ana.token,
      ana.user.id,
      'busca-secreta',
      'cookie-secreto',
      'nota-secreta',
      '"diastolic"',
    ];
    for (const secret of forbidden) expect(output).not.toContain(secret);
  });

  it('não envia erros de quem chamou', async () => {
    await request(app.getHttpServer()).get('/notifications').expect(401);
    await request(app.getHttpServer()).get('/nao-existe').expect(404);
    await request(app.getHttpServer()).post('/auth/login').send({}).expect(400);

    expect(await sentEvents()).toEqual([]);
  });
});
