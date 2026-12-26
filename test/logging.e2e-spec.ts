import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Error as MongooseError } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Public } from '../src/auth/public.decorator.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

@Controller('probe')
class ProbeController {
  @Public()
  @Get('fail')
  fail() {
    throw new TypeError('falha proposital');
  }

  @Public()
  @Get('fail-with-value')
  failWithValue() {
    throw new MongooseError.CastError('Number', 'valor-secreto', 'systolic');
  }
}

type RequestLine = {
  level: string;
  msg: string;
  req: { id: string; method: string; path: string };
  res: { statusCode: number };
  responseTime: number;
  userId?: string;
};

describe('Log das requisições (e2e)', () => {
  const logs: string[] = [];
  let startupLogs: string[];
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [ProbeController], logs });
    startupLogs = [...logs];
  });

  beforeEach(async () => {
    await resetDatabase(app);
    logs.length = 0;
  });

  afterAll(async () => {
    await app?.close();
  });

  /** As linhas de requisição concluída, na ordem em que saíram. */
  function requestLines(): RequestLine[] {
    return logs.map((line) => JSON.parse(line)).filter((line) => 'responseTime' in line);
  }

  it('avisa que a API subiu, sem listar cada módulo e rota', () => {
    expect(startupLogs.map((line) => JSON.parse(line).msg)).toEqual([
      'Nest application successfully started',
    ]);
  });

  it.each([
    ['info', 'POST', '/auth/login', 400],
    ['info', 'GET', '/notifications', 401],
    ['info', 'GET', '/nao-existe', 404],
    ['error', 'GET', '/probe/fail', 500],
  ] as const)('grava uma linha "%s" para %s %s %i', async (level, method, path, status) => {
    const server = request(app.getHttpServer());
    await (method === 'GET' ? server.get(path) : server.post(path)).expect(status);

    const lines = requestLines();
    expect(lines).toEqual([
      {
        level,
        time: expect.any(Number),
        req: { id: expect.any(String), method, path },
        res: { statusCode: status },
        responseTime: expect.any(Number),
        msg: `${method} ${path} ${status} ${lines[0]?.responseTime}ms`,
      },
    ]);
  });

  it('identifica o usuário quando há token', async () => {
    const { user, token } = await createUser(app);
    logs.length = 0;

    await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(requestLines()).toMatchObject([
      { level: 'info', userId: user.id, res: { statusCode: 200 } },
    ]);
  });

  it('devolve o id da requisição e ignora um enviado por quem chama', async () => {
    const send = () =>
      request(app.getHttpServer()).get('/notifications').set('X-Request-Id', 'forjado');

    const ids = [await send(), await send()].map((res) => res.headers['x-request-id']);

    expect(requestLines().map(({ req }) => req.id)).toEqual(ids);
    expect(new Set([...ids, 'forjado']).size).toBe(3);
  });

  it('não grava dados pessoais, credenciais nem medições', async () => {
    const secrets = {
      name: 'Nome Secreto',
      email: 'email-secreto@example.com',
      password: 'senha-secreta',
    };
    const { user, token } = await createUser(app, secrets);
    await request(app.getHttpServer())
      .post(`/patients/${user.id}/records/blood-pressure`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        occurredAt: '2026-01-10T12:00:00Z',
        systolic: 151,
        diastolic: 97,
        notes: 'nota-secreta',
      })
      .expect(201);
    await request(app.getHttpServer())
      .get('/notifications?email=busca-secreta')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    // Cadastro, login, registro e lista: sem isto, um log vazio também passaria.
    expect(requestLines()).toHaveLength(4);
    const output = logs.join('');
    for (const secret of [...Object.values(secrets), token, 'nota-secreta', 'busca-secreta']) {
      expect(output).not.toContain(secret);
    }
    expect(output).not.toMatch(/systolic|diastolic/);
  });

  it('num erro interno, grava também a causa, com o mesmo id', async () => {
    const res = await request(app.getHttpServer()).get('/probe/fail').expect(500);

    expect(res.body.error.message).toBe('Erro interno do servidor.');
    const [cause, line, ...others] = logs.map((entry) => JSON.parse(entry));
    expect(cause).toMatchObject({
      level: 'error',
      msg: 'falha proposital',
      err: { type: 'TypeError', message: 'falha proposital' },
    });
    expect(cause.err.stack).toContain('ProbeController.fail');
    expect(cause.req.id).toBe(line.req.id);
    expect(cause.req.id).toBe(res.headers['x-request-id']);
    expect(others).toEqual([]);
  });

  it('num erro do banco, a causa diz o campo e não o valor', async () => {
    await request(app.getHttpServer()).get('/probe/fail-with-value').expect(500);

    expect(JSON.parse(logs[0]!).err).toMatchObject({
      type: 'CastError',
      message: 'Campo inválido: systolic.',
    });
    expect(logs.join('')).not.toContain('valor-secreto');
  });

  it('num erro de quem chamou, grava só a linha da requisição', async () => {
    await request(app.getHttpServer()).get('/notifications').expect(401);

    expect(logs).toHaveLength(1);
  });

  it('não grava as chamadas ao health check', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);

    expect(logs).toEqual([]);
  });
});
