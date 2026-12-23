import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const forbidden = { error: { code: 'FORBIDDEN', message: 'Acesso negado.' } };
const alreadyInvited = {
  error: { code: 'CONFLICT', message: 'Já existe um convite ativo para este e-mail.' },
};

describe('Vínculos (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(() => resetDatabase(app));

  afterAll(async () => {
    await app?.close();
  });

  function invite(token: string, body: object) {
    return request(app.getHttpServer())
      .post('/care-links')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  function list(token: string) {
    return request(app.getHttpServer()).get('/care-links').set('Authorization', `Bearer ${token}`);
  }

  describe('POST /care-links', () => {
    it('cria um convite pendente, com o e-mail normalizado', async () => {
      const ana = await createUser(app);

      const res = await invite(ana.token, { email: ' Carla@Example.com ' }).expect(201);

      expect(res.body).toEqual({
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        caregiverEmail: 'carla@example.com',
        status: 'pending',
        createdAt: expect.any(String),
      });
    });

    it('não revela se o e-mail tem conta', async () => {
      const ana = await createUser(app);
      await createUser(app, { email: 'carla@example.com', role: 'caregiver' });
      await createUser(app, { email: 'bruno@example.com', role: 'patient' });

      for (const email of ['carla@example.com', 'bruno@example.com', 'ninguem@example.com']) {
        const { body } = await invite(ana.token, { email }).expect(201);
        const { id, createdAt, ...rest } = body;

        expect(rest).toEqual({ caregiverEmail: email, status: 'pending' });
        expect([typeof id, typeof createdAt]).toEqual(['string', 'string']);
      }
    });

    it.each([{}, { email: 'carla' }, { email: null }, { email: { $ne: null } }])(
      'recusa %j',
      async (body) => {
        const ana = await createUser(app);

        const res = await invite(ana.token, body).expect(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      },
    );

    it('recusa um segundo convite ativo para o mesmo e-mail', async () => {
      const ana = await createUser(app);
      await invite(ana.token, { email: 'carla@example.com' }).expect(201);

      for (const email of ['carla@example.com', 'CARLA@example.com']) {
        await invite(ana.token, { email }).expect(409).expect(alreadyInvited);
      }
    });

    it('cria só um de três convites simultâneos', async () => {
      const ana = await createUser(app);

      const responses = await Promise.all(
        [1, 2, 3].map(() => invite(ana.token, { email: 'carla@example.com' })),
      );

      expect(responses.map((res) => res.status).toSorted()).toEqual([201, 409, 409]);
      const { body } = await list(ana.token);
      expect(body).toHaveLength(1);
    });

    it('aceita o mesmo cuidador em dois pacientes, e vários cuidadores em um', async () => {
      const ana = await createUser(app);
      const bruno = await createUser(app);

      await invite(ana.token, { email: 'carla@example.com' }).expect(201);
      await invite(bruno.token, { email: 'carla@example.com' }).expect(201);
      await invite(ana.token, { email: 'davi@example.com' }).expect(201);
    });

    it('recusa cuidador', async () => {
      const carla = await createUser(app, { role: 'caregiver' });

      await invite(carla.token, { email: 'davi@example.com' }).expect(403).expect(forbidden);
    });

    it('exige token', () =>
      request(app.getHttpServer())
        .post('/care-links')
        .send({ email: 'carla@example.com' })
        .expect(401));
  });

  describe('GET /care-links', () => {
    it('mostra ao paciente só os que ele enviou, do mais recente ao mais antigo', async () => {
      const ana = await createUser(app);
      const bruno = await createUser(app);
      const first = await invite(ana.token, { email: 'carla@example.com' });
      const second = await invite(ana.token, { email: 'davi@example.com' });
      await invite(bruno.token, { email: 'carla@example.com' });

      const res = await list(ana.token).expect(200);
      expect(res.body).toEqual([second.body, first.body]);
    });

    it('mostra ao cuidador só os que recebeu, com o id e o nome de cada paciente', async () => {
      const ana = await createUser(app, { name: 'Ana' });
      const bruno = await createUser(app, { name: 'Bruno' });
      const carla = await createUser(app, { email: 'carla@example.com', role: 'caregiver' });
      const fromAna = await invite(ana.token, { email: 'carla@example.com' });
      const fromBruno = await invite(bruno.token, { email: 'carla@example.com' });
      await invite(ana.token, { email: 'davi@example.com' });

      const res = await list(carla.token).expect(200);
      expect(res.body).toEqual([
        { ...fromBruno.body, patient: { id: bruno.user.id, name: 'Bruno' } },
        { ...fromAna.body, patient: { id: ana.user.id, name: 'Ana' } },
      ]);
    });

    it('mostra o convite a quem se cadastra depois dele', async () => {
      const ana = await createUser(app);
      const { body: link } = await invite(ana.token, { email: 'carla@example.com' });
      const carla = await createUser(app, { email: 'Carla@example.com', role: 'caregiver' });

      const res = await list(carla.token).expect(200);
      expect(res.body).toMatchObject([{ id: link.id }]);
    });

    it('não mostra ao paciente os convites feitos ao e-mail dele', async () => {
      const ana = await createUser(app);
      const bruno = await createUser(app, { email: 'bruno@example.com' });
      await invite(ana.token, { email: 'bruno@example.com' }).expect(201);

      await list(bruno.token).expect(200).expect([]);
    });

    it('exige token', () => request(app.getHttpServer()).get('/care-links').expect(401));
  });
});
