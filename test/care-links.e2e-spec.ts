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

const linkNotFound = { error: { code: 'NOT_FOUND', message: 'Convite não encontrado.' } };
const notPending = { error: { code: 'CONFLICT', message: 'O convite não está mais pendente.' } };
const alreadyEnded = { error: { code: 'CONFLICT', message: 'O vínculo já foi encerrado.' } };

type Action = 'accept' | 'decline' | 'revoke';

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

  function change(token: string, id: string, action: Action) {
    return request(app.getHttpServer())
      .post(`/care-links/${id}/${action}`)
      .set('Authorization', `Bearer ${token}`);
  }

  /** Ana convida Carla. Devolve as duas e o convite, ainda pendente. */
  async function createInvite() {
    const ana = await createUser(app, { name: 'Ana', timezone: 'America/Manaus' });
    const carla = await createUser(app, { email: 'carla@example.com', role: 'caregiver' });
    const { body: link } = await invite(ana.token, { email: 'carla@example.com' }).expect(201);

    return { ana, carla, link };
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

  describe('POST /care-links/:id/accept', () => {
    it('aceita e passa a mostrar o fuso e as metas do paciente', async () => {
      const { ana, carla, link } = await createInvite();
      const accepted = {
        ...link,
        status: 'accepted',
        patient: {
          id: ana.user.id,
          name: 'Ana',
          timezone: 'America/Manaus',
          targets: ana.user.targets,
        },
      };

      const res = await change(carla.token, link.id, 'accept').expect(200);

      expect(res.body).toEqual(accepted);
      expect((await list(carla.token)).body).toEqual([accepted]);
      expect((await list(ana.token)).body).toEqual([{ ...link, status: 'accepted' }]);
    });
  });

  describe('POST /care-links/:id/decline', () => {
    it('recusa sem mostrar o fuso nem as metas', async () => {
      const { ana, carla, link } = await createInvite();

      const res = await change(carla.token, link.id, 'decline').expect(200);

      expect(res.body).toEqual({
        ...link,
        status: 'declined',
        patient: { id: ana.user.id, name: 'Ana' },
      });
    });
  });

  describe('POST /care-links/:id/revoke', () => {
    it('cancela um convite pendente', async () => {
      const { ana, link } = await createInvite();

      const res = await change(ana.token, link.id, 'revoke').expect(200);
      expect(res.body).toEqual({ ...link, status: 'revoked' });
    });

    it('encerra um vínculo aceito e esconde de novo o fuso e as metas', async () => {
      const { ana, carla, link } = await createInvite();
      await change(carla.token, link.id, 'accept').expect(200);

      await change(ana.token, link.id, 'revoke').expect(200);

      const { body } = await list(carla.token);
      expect(body).toEqual([
        { ...link, status: 'revoked', patient: { id: ana.user.id, name: 'Ana' } },
      ]);
    });
  });

  describe('mudanças de estado', () => {
    it.each<{ done: Action[]; action: Action; error: object }>([
      { done: ['accept'], action: 'accept', error: notPending },
      { done: ['accept'], action: 'decline', error: notPending },
      { done: ['decline'], action: 'accept', error: notPending },
      { done: ['decline'], action: 'decline', error: notPending },
      { done: ['revoke'], action: 'accept', error: notPending },
      { done: ['revoke'], action: 'decline', error: notPending },
      { done: ['accept', 'revoke'], action: 'accept', error: notPending },
      { done: ['decline'], action: 'revoke', error: alreadyEnded },
      { done: ['revoke'], action: 'revoke', error: alreadyEnded },
    ])('depois de $done, recusa $action', async ({ done, action, error }) => {
      const { ana, carla, link } = await createInvite();
      const tokenFor = (name: Action) => (name === 'revoke' ? ana.token : carla.token);
      for (const step of done) await change(tokenFor(step), link.id, step).expect(200);
      const { body: before } = await list(ana.token);

      await change(tokenFor(action), link.id, action).expect(409).expect(error);

      expect((await list(ana.token)).body).toEqual(before);
    });

    it.each<Action>(['decline', 'revoke'])('permite convidar de novo depois de %s', async (end) => {
      const { ana, carla, link } = await createInvite();
      await change(end === 'revoke' ? ana.token : carla.token, link.id, end).expect(200);

      const again = await invite(ana.token, { email: 'carla@example.com' }).expect(201);

      await change(carla.token, again.body.id, 'accept').expect(200);
      const { body } = await list(ana.token);
      expect(body.map((item: { status: string }) => item.status)).toEqual([
        'accepted',
        end === 'revoke' ? 'revoked' : 'declined',
      ]);
    });

    it('termina revogado quando aceitar e revogar chegam juntos', async () => {
      const { ana, carla, link } = await createInvite();
      let id: string = link.id;

      for (let round = 0; round < 10; round++) {
        const [, revoked] = await Promise.all([
          change(carla.token, id, 'accept'),
          change(ana.token, id, 'revoke'),
        ]);

        expect(revoked.status).toBe(200);
        expect((await list(ana.token)).body[0]).toMatchObject({ id, status: 'revoked' });
        id = (await invite(ana.token, { email: 'carla@example.com' }).expect(201)).body.id;
      }
    });

    it('esconde o vínculo de quem não faz parte dele', async () => {
      const { ana, link } = await createInvite();
      const davi = await createUser(app, { role: 'caregiver' });
      const bruno = await createUser(app);

      await change(davi.token, link.id, 'accept').expect(404).expect(linkNotFound);
      await change(davi.token, link.id, 'decline').expect(404).expect(linkNotFound);
      await change(bruno.token, link.id, 'revoke').expect(404).expect(linkNotFound);

      expect((await list(ana.token)).body).toEqual([link]);
    });

    it('recusa o papel errado', async () => {
      const { ana, carla, link } = await createInvite();

      await change(ana.token, link.id, 'accept').expect(403).expect(forbidden);
      await change(ana.token, link.id, 'decline').expect(403).expect(forbidden);
      await change(carla.token, link.id, 'revoke').expect(403).expect(forbidden);

      expect((await list(ana.token)).body).toEqual([link]);
    });

    it('responde 404 a id inexistente e 400 a id malformado', async () => {
      const { ana, carla } = await createInvite();
      const missing = '0123456789abcdef01234567';

      for (const action of ['accept', 'decline', 'revoke'] as const) {
        const { token } = action === 'revoke' ? ana : carla;

        await change(token, missing, action).expect(404).expect(linkNotFound);
        const res = await change(token, 'abc', action).expect(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
    });

    it('exige token', () =>
      request(app.getHttpServer()).post('/care-links/0123456789abcdef01234567/accept').expect(401));
  });
});
