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
});
