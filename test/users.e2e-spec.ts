import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const unauthorized = { error: { code: 'UNAUTHORIZED', message: 'Não autenticado.' } };

describe('Perfil (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(() => resetDatabase(app));

  afterAll(async () => {
    await app?.close();
  });

  describe('GET /users/me', () => {
    function me(authorization?: string) {
      const req = request(app.getHttpServer()).get('/users/me');
      return authorization ? req.set('Authorization', authorization) : req;
    }

    it('devolve o dono do token', async () => {
      const ana = await createUser(app, { name: 'Ana' });
      const bruno = await createUser(app, { name: 'Bruno', role: 'caregiver' });

      await me(`Bearer ${ana.token}`).expect(200).expect(ana.user);
      await me(`Bearer ${bruno.token}`).expect(200).expect(bruno.user);
    });

    it('recusa quem não manda um token válido', async () => {
      const { token, user } = await createUser(app);
      const payload = { sub: user.id, role: user.role };
      const forged = new JwtService().sign(payload, { secret: 'outro-segredo'.repeat(3) });
      const expired = app.get(JwtService).sign(payload, { expiresIn: -10 });

      const headers = [
        undefined,
        'Bearer abc',
        `Basic ${token}`,
        `Bearer ${forged}`,
        `Bearer ${expired}`,
      ];
      for (const header of headers) await me(header).expect(401).expect(unauthorized);
    });

    it('recusa token de usuário que não existe mais', async () => {
      const { token } = await createUser(app);
      await resetDatabase(app);

      await me(`Bearer ${token}`).expect(401).expect(unauthorized);
    });
  });

  describe('PATCH /users/me', () => {
    function update(token: string, body: object) {
      return request(app.getHttpServer())
        .patch('/users/me')
        .set('Authorization', `Bearer ${token}`)
        .send(body);
    }

    it('muda só o nome, sem mexer no fuso nem nas metas', async () => {
      const { token, user } = await createUser(app, { timezone: 'Europe/Lisbon' });

      await update(token, { name: ' Ana Lima ' })
        .expect(200)
        .expect({ ...user, name: 'Ana Lima' });
    });

    it('grava o nome oficial do fuso', async () => {
      const { token } = await createUser(app);

      const res = await update(token, { timezone: 'europe/lisbon' }).expect(200);
      expect(res.body.timezone).toBe('Europe/Lisbon');
    });

    it('muda uma meta e mantém as outras, inclusive as já alteradas', async () => {
      const { token, user } = await createUser(app);

      await update(token, { targets: { highSystolic: 130 } }).expect(200);
      const res = await update(token, { targets: { lowGlucose: 80 } }).expect(200);

      expect(res.body).toEqual({
        ...user,
        targets: { ...user.targets, highSystolic: 130, lowGlucose: 80 },
      });
    });

    it('não altera outros usuários', async () => {
      const ana = await createUser(app);
      const bruno = await createUser(app);

      await update(ana.token, { name: 'Outra' }).expect(200);

      const res = await request(app.getHttpServer())
        .get('/users/me')
        .set('Authorization', `Bearer ${bruno.token}`);
      expect(res.body).toEqual(bruno.user);
    });

    it.each([{}, { foo: 1 }, { targets: {} }, { targets: { foo: 1 } }])(
      'recusa %j, que não muda nada',
      async (body) => {
        const { token } = await createUser(app);

        await update(token, body)
          .expect(400)
          .expect({
            error: { code: 'BAD_REQUEST', message: 'Informe ao menos um campo para atualizar.' },
          });
      },
    );

    it.each([
      { name: null },
      { name: '  ' },
      { timezone: 'Marte/Olympus' },
      { targets: null },
      { targets: [] },
      { targets: [{ lowGlucose: 80 }] },
      { targets: { lowGlucose: null } },
      { targets: { lowGlucose: 100 } },
      { targets: { highSystolic: 130.5 } },
      // As faixas não se cruzam: a baixa nunca alcança a alta.
      { targets: { lowSystolic: 110 } },
      { targets: { highSystolic: 109 } },
      { targets: { lowDiastolic: 70 } },
      { targets: { highDiastolic: 69 } },
    ])('recusa %j, que é inválido', async (body) => {
      const { token } = await createUser(app);

      const res = await update(token, body).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('não deixa cuidador ter metas', async () => {
      const { token } = await createUser(app, { role: 'caregiver' });

      await update(token, { name: 'Bruno', targets: { lowGlucose: 80 } })
        .expect(403)
        .expect({ error: { code: 'FORBIDDEN', message: 'Só pacientes têm metas.' } });
    });

    it('ignora e-mail, papel e senha', async () => {
      const { token, user } = await createUser(app);
      const change = { email: 'x@example.com', role: 'caregiver', password: 'outra-senha' };

      await update(token, { ...change, name: 'Ana Lima' })
        .expect(200)
        .expect({ ...user, name: 'Ana Lima' });

      const login = { email: user.email, password: 'senha-segura' };
      await request(app.getHttpServer()).post('/auth/login').send(login).expect(200);
    });

    it('recusa token de usuário que não existe mais', async () => {
      const { token } = await createUser(app);
      await resetDatabase(app);

      await update(token, { name: 'Ana Lima' }).expect(401).expect(unauthorized);
    });
  });
});
