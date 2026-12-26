import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { addDays, today } from '../src/lib/days.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const patientNotFound = { error: { code: 'NOT_FOUND', message: 'Paciente não encontrado.' } };
const january = { from: '2026-01-01', to: '2026-01-31' };

describe('Relatórios (e2e)', () => {
  let app: INestApplication<App>;
  let ana: LoginResponseDto;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    ana = await createUser(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function create(type: string, body: object, { user, token } = ana): Promise<void> {
    await request(app.getHttpServer())
      .post(`/patients/${user.id}/records/${type}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body)
      .expect(201);
  }

  function createDose(status: string, occurredAt = '2026-01-10T12:00:00Z', owner = ana) {
    return create('dose', { occurredAt, medicationName: 'Losartana', status }, owner);
  }

  function report(name: string, query: object = {}, reader = ana) {
    return request(app.getHttpServer())
      .get(`/patients/${ana.user.id}/reports/${name}`)
      .query(query)
      .set('Authorization', `Bearer ${reader.token}`);
  }

  /** Cadastra um cuidador com vínculo aceito com a Ana. */
  async function linkCaregiver(timezone?: string) {
    const carla = await createUser(app, { role: 'caregiver', timezone });
    const server = app.getHttpServer();
    const { body: link } = await request(server)
      .post('/care-links')
      .set('Authorization', `Bearer ${ana.token}`)
      .send({ email: carla.user.email })
      .expect(201);
    await request(server)
      .post(`/care-links/${link.id}/accept`)
      .set('Authorization', `Bearer ${carla.token}`)
      .expect(200);

    return { carla, linkId: link.id as string };
  }

  describe('GET /patients/:patientId/reports/adherence', () => {
    it('soma tomadas e puladas e calcula o percentual', async () => {
      for (const status of ['taken', 'taken', 'taken', 'skipped']) await createDose(status);

      await report('adherence', january)
        .expect(200)
        .expect({ ...january, taken: 3, skipped: 1, percentage: 75 });
    });

    it('arredonda o percentual para uma casa', async () => {
      for (const status of ['taken', 'skipped', 'skipped']) await createDose(status);

      const res = await report('adherence', january).expect(200);
      expect(res.body.percentage).toBe(33.3);
    });

    it('sem doses, responde zeros e percentual nulo', async () => {
      await report('adherence', january)
        .expect(200)
        .expect({ ...january, taken: 0, skipped: 0, percentage: null });
    });

    it('ignora outros tipos e doses de outro paciente', async () => {
      const bruno = await createUser(app);
      await createDose('taken');
      await createDose('skipped', undefined, bruno);
      await create('weight', { occurredAt: '2026-01-10T12:00:00Z', value: 70 });

      const res = await report('adherence', january).expect(200);
      expect(res.body).toMatchObject({ taken: 1, skipped: 0 });
    });
  });

  describe('período', () => {
    it('usa por padrão os últimos 30 dias, contando hoje', async () => {
      const to = today('America/Sao_Paulo');
      const from = addDays(to, -29);
      await createDose('taken', new Date().toISOString());
      await createDose('taken', `${from}T00:00:00-03:00`);
      await createDose('skipped', `${addDays(from, -1)}T23:59:59-03:00`);

      await report('adherence')
        .expect(200)
        .expect({ from, to, taken: 2, skipped: 0, percentage: 100 });
    });

    it('segue o fuso do paciente, também para o cuidador em outro fuso', async () => {
      const { carla } = await linkCaregiver('Asia/Tokyo');
      const day = { from: '2026-01-10', to: '2026-01-10' };
      // Em São Paulo, o dia 10 vai das 03:00Z às 03:00Z do dia seguinte.
      await createDose('skipped', '2026-01-10T02:59:59Z');
      await createDose('taken', '2026-01-10T03:00:00Z');
      await createDose('taken', '2026-01-11T02:59:59Z');
      await createDose('skipped', '2026-01-11T03:00:00Z');

      for (const reader of [ana, carla]) {
        await report('adherence', day, reader)
          .expect(200)
          .expect({ ...day, taken: 2, skipped: 0, percentage: 100 });
      }
    });

    it('recusa mais de 366 dias', async () => {
      await report('adherence', { from: '2024-01-01', to: '2024-12-31' }).expect(200);

      await report('adherence', { from: '2024-01-01', to: '2025-01-01' })
        .expect(400)
        .expect({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Dados inválidos.',
            details: [{ path: 'from', message: 'O período pode ter no máximo 366 dias.' }],
          },
        });
    });

    it.each([
      ['from=2026-02-30', 'from'],
      ['from=', 'from'],
      ['from=2026-01-01&from=2026-01-02', 'from'],
      ['from=2026-01-10&to=2026-01-09', 'to'],
    ])('recusa %s', async (query, path) => {
      const res = await request(app.getHttpServer())
        .get(`/patients/${ana.user.id}/reports/adherence?${query}`)
        .set('Authorization', `Bearer ${ana.token}`)
        .expect(400);

      expect(res.body.error.details[0].path).toBe(path);
    });
  });

  describe.each(['adherence'])('acesso a %s', (name) => {
    it('abre para o cuidador só enquanto o vínculo está aceito', async () => {
      const { carla, linkId } = await linkCaregiver();
      await report(name, january, carla).expect(200);

      await request(app.getHttpServer())
        .post(`/care-links/${linkId}/revoke`)
        .set('Authorization', `Bearer ${ana.token}`)
        .expect(200);

      await report(name, january, carla).expect(404).expect(patientNotFound);
    });

    it('esconde de quem não tem vínculo', async () => {
      const bruno = await createUser(app);
      const davi = await createUser(app, { role: 'caregiver' });

      await report(name, january, bruno).expect(404).expect(patientNotFound);
      await report(name, january, davi).expect(404).expect(patientNotFound);
    });

    it('exige token', () =>
      request(app.getHttpServer()).get(`/patients/${ana.user.id}/reports/${name}`).expect(401));
  });
});
