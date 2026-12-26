import type { INestApplication } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { Error as MongooseError } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { initSentry } from '../src/observability/sentry.js';
import { RecordsService } from '../src/records/records.service.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const secrets = {
  name: 'Nome Secreto',
  email: 'email-secreto@example.com',
  password: 'senha-secreta',
};

// Montado ao rodar: o Sentry envia as linhas de código em volta do erro, e elas incluem este arquivo.
const rejectedValue = ['valor', 'secreto'].join('-');

describe('Erros no Sentry (e2e)', () => {
  /** O que sairia para o Sentry, já no formato de envio. */
  const sent: string[] = [];
  let app: INestApplication<App>;
  let ana: LoginResponseDto;

  beforeAll(async () => {
    app = await createTestApp({ logs: [] });
  });

  beforeEach(async () => {
    await resetDatabase(app);
    ana = await createUser(app, secrets);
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

  /** Um erro como o do Mongoose, com o valor recusado dentro da mensagem. */
  function databaseError() {
    return new MongooseError.CastError('Number', rejectedValue, 'systolic');
  }

  /** Cada envio tem cabeçalho, tipo e conteúdo, um por linha. */
  async function sentEvents() {
    await Sentry.flush();
    return sent.map((envelope) => JSON.parse(envelope.split('\n')[2]!));
  }

  // Primeiro teste do arquivo: o Sentry ainda não foi ligado, como na falta da SENTRY_DSN.
  it('sem configuração, não envia nada e a API responde igual', async () => {
    vi.spyOn(app.get(RecordsService), 'create').mockRejectedValue(databaseError());

    await createPressure().expect(500);

    expect(Sentry.isInitialized()).toBe(false);
  });

  describe('com o Sentry ligado', () => {
    beforeAll(() => {
      initSentry('https://chave@sentry.example.com/1', () =>
        Sentry.createTransport({ recordDroppedEvent: () => undefined }, async ({ body }) => {
          sent.push(typeof body === 'string' ? body : new TextDecoder().decode(body));
          return {};
        }),
      );
    });

    it('envia o erro interno com o id da requisição', async () => {
      vi.spyOn(app.get(RecordsService), 'create').mockRejectedValue(databaseError());

      const res = await createPressure().expect(500);

      const events = await sentEvents();
      expect(events).toHaveLength(1);
      expect(events[0].tags).toEqual({ requestId: res.headers['x-request-id'] });
      expect(events[0].exception.values).toMatchObject([
        { type: 'CastError', value: 'Campo inválido: systolic.' },
      ]);
      expect(events[0].exception.values[0].stacktrace.frames.length).toBeGreaterThan(0);
    });

    it('envia também a falha de um aviso, que não aparece na resposta', async () => {
      vi.spyOn(app.get(NotificationsService), 'notifyIfOutOfTarget').mockRejectedValue(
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
      vi.spyOn(app.get(RecordsService), 'create').mockRejectedValue(databaseError());

      await createPressure().expect(500);

      await sentEvents();
      expect(sent).toHaveLength(1);
      const output = sent.join('');
      const forbidden = [
        ...Object.values(secrets),
        ana.token,
        ana.user.id,
        'busca-secreta',
        'cookie-secreto',
        'nota-secreta',
        rejectedValue,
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
});
