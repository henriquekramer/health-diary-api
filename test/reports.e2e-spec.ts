import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { type Connection, Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { addDays, today } from '../src/lib/days.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const patientNotFound = { error: { code: 'NOT_FOUND', message: 'Paciente não encontrado.' } };
const NOON = '2026-01-10T12:00:00Z';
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

  function createDose(status: string, occurredAt = NOON, owner = ana) {
    return create('dose', { occurredAt, medicationName: 'Losartana', status }, owner);
  }

  function createWeight(value: number, occurredAt: string) {
    return create('weight', { occurredAt, value });
  }

  function createPressure(systolic: number, diastolic: number, occurredAt = NOON) {
    return create('blood-pressure', { occurredAt, systolic, diastolic });
  }

  function createGlucose(value: number, fasting: boolean, occurredAt = NOON) {
    return create('glucose', { occurredAt, value, fasting });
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
      await create('weight', { occurredAt: NOON, value: 70 });

      const res = await report('adherence', january).expect(200);
      expect(res.body).toMatchObject({ taken: 1, skipped: 0 });
    });
  });

  describe('GET /patients/:patientId/reports/out-of-range', () => {
    // Metas padrão: pressão de 90/60 até antes de 140/90, glicemia de 70 a 130 em jejum e até 180 fora dele.
    it.each([
      [139, 89, 0],
      [140, 89, 1],
      [139, 90, 1],
      // Os dois valores altos são uma medição só.
      [150, 95, 1],
      [90, 60, 0],
      [89, 60, 1],
      [90, 59, 1],
      [80, 50, 1],
    ])('pressão %d/%d conta %d vez(es)', async (systolic, diastolic, count) => {
      await createPressure(systolic, diastolic);

      const days = count ? [{ day: '2026-01-10', bloodPressure: count, glucose: 0 }] : [];
      await report('out-of-range', january)
        .expect(200)
        .expect({ ...january, days });
    });

    it.each([
      [70, true, 0],
      [69, true, 1],
      [130, true, 0],
      [131, true, 1],
      [70, false, 0],
      [69, false, 1],
      [180, false, 0],
      [181, false, 1],
    ])('glicemia %d com jejum=%s conta %d vez(es)', async (value, fasting, count) => {
      await createGlucose(value, fasting);

      const days = count ? [{ day: '2026-01-10', bloodPressure: 0, glucose: count }] : [];
      await report('out-of-range', january)
        .expect(200)
        .expect({ ...january, days });
    });

    it('junta os tipos por dia, do mais antigo ao mais recente', async () => {
      await createGlucose(200, true, '2026-01-12T12:00:00Z');
      await createPressure(150, 80);
      await createPressure(160, 80);
      await createPressure(120, 80);
      await createGlucose(60, false);
      await createGlucose(100, true, '2026-01-11T12:00:00Z');

      const res = await report('out-of-range', january).expect(200);
      expect(res.body.days).toEqual([
        { day: '2026-01-10', bloodPressure: 2, glucose: 1 },
        { day: '2026-01-12', bloodPressure: 0, glucose: 1 },
      ]);
    });

    it('ignora peso, sintoma, dose e outro paciente', async () => {
      const bruno = await createUser(app);
      await create('weight', { occurredAt: NOON, value: 200 });
      await create('symptom', { occurredAt: NOON, description: 'Tontura', intensity: 10 });
      await createDose('skipped');
      await create('glucose', { occurredAt: NOON, value: 300, fasting: true }, bruno);

      const res = await report('out-of-range', january).expect(200);
      expect(res.body.days).toEqual([]);
    });

    it('usa as metas atuais, também para registros antigos', async () => {
      await createPressure(135, 80);
      await createGlucose(75, true);
      expect((await report('out-of-range', january)).body.days).toEqual([]);

      await request(app.getHttpServer())
        .patch('/users/me')
        .set('Authorization', `Bearer ${ana.token}`)
        .send({ targets: { highSystolic: 130, lowGlucose: 80 } })
        .expect(200);

      const res = await report('out-of-range', january).expect(200);
      expect(res.body.days).toEqual([{ day: '2026-01-10', bloodPressure: 1, glucose: 1 }]);
    });

    it('usa o padrão da pressão baixa em conta criada antes de essa meta existir', async () => {
      await app
        .get<Connection>(getConnectionToken())
        .collection('users')
        .updateOne(
          { _id: new Types.ObjectId(ana.user.id) },
          { $unset: { 'targets.lowSystolic': '', 'targets.lowDiastolic': '' } },
        );
      await createPressure(80, 50);

      const res = await report('out-of-range', january).expect(200);
      expect(res.body.days).toEqual([{ day: '2026-01-10', bloodPressure: 1, glucose: 0 }]);
    });

    it('põe o registro perto da meia-noite no dia do fuso do paciente', async () => {
      await createPressure(150, 80, '2026-01-10T02:59:59Z');
      await createPressure(150, 80, '2026-01-10T03:00:00Z');

      const res = await report('out-of-range', january).expect(200);
      expect(res.body.days.map(({ day }: { day: string }) => day)).toEqual([
        '2026-01-09',
        '2026-01-10',
      ]);
    });

    it('respeita o período', async () => {
      await createPressure(150, 80, '2026-01-10T12:00:00Z');
      await createPressure(150, 80, '2026-01-20T12:00:00Z');

      const res = await report('out-of-range', { from: '2026-01-15', to: '2026-01-31' });
      expect(res.body.days).toEqual([{ day: '2026-01-20', bloodPressure: 1, glucose: 0 }]);
    });
  });

  // Em janeiro de 2026, as segundas são 5, 12, 19 e 26.
  describe('GET /patients/:patientId/reports/weekly-averages', () => {
    function averages(type: string, period: object = january) {
      return report('weekly-averages', { ...period, type });
    }

    it('calcula a média de peso de cada semana, da mais antiga à mais recente', async () => {
      await createWeight(80, '2026-01-13T12:00:00Z');
      await createWeight(70, '2026-01-05T12:00:00Z');
      await createWeight(70, '2026-01-07T12:00:00Z');
      await createWeight(71, '2026-01-09T12:00:00Z');

      await averages('weight')
        .expect(200)
        .expect({
          ...january,
          type: 'weight',
          weeks: [
            { weekStart: '2026-01-05', average: 70.3, count: 3 },
            { weekStart: '2026-01-12', average: 80, count: 1 },
          ],
        });
    });

    it('calcula a sistólica e a diastólica separadas', async () => {
      await createPressure(120, 80, '2026-01-05T12:00:00Z');
      await createPressure(125, 81, '2026-01-06T12:00:00Z');

      await averages('blood-pressure')
        .expect(200)
        .expect({
          ...january,
          type: 'blood-pressure',
          weeks: [{ weekStart: '2026-01-05', systolic: 122.5, diastolic: 80.5, count: 2 }],
        });
    });

    it('separa a glicemia em jejum e fora dele, com nulo no que faltar', async () => {
      await createGlucose(90, true, '2026-01-05T12:00:00Z');
      await createGlucose(95, true, '2026-01-06T12:00:00Z');
      await createGlucose(150, false, '2026-01-06T15:00:00Z');
      await createGlucose(160, false, '2026-01-13T15:00:00Z');
      await createGlucose(100, true, '2026-01-20T12:00:00Z');

      await averages('glucose')
        .expect(200)
        .expect({
          ...january,
          type: 'glucose',
          weeks: [
            {
              weekStart: '2026-01-05',
              fasting: { average: 92.5, count: 2 },
              nonFasting: { average: 150, count: 1 },
            },
            {
              weekStart: '2026-01-12',
              fasting: null,
              nonFasting: { average: 160, count: 1 },
            },
            {
              weekStart: '2026-01-19',
              fasting: { average: 100, count: 1 },
              nonFasting: null,
            },
          ],
        });
    });

    it('vira a semana na segunda-feira, no fuso do paciente', async () => {
      // 23:59:59 de domingo e 00:00 de segunda, em São Paulo.
      await createWeight(70, '2026-01-12T02:59:59Z');
      await createWeight(80, '2026-01-12T03:00:00Z');

      const res = await averages('weight').expect(200);
      expect(res.body.weeks).toEqual([
        { weekStart: '2026-01-05', average: 70, count: 1 },
        { weekStart: '2026-01-12', average: 80, count: 1 },
      ]);
    });

    it('junta numa semana só os dias dos dois lados da virada do ano', async () => {
      await createWeight(70, '2025-12-30T12:00:00Z');
      await createWeight(72, '2026-01-02T12:00:00Z');

      const res = await averages('weight', { from: '2025-12-01', to: '2026-01-31' }).expect(200);
      expect(res.body.weeks).toEqual([{ weekStart: '2025-12-29', average: 71, count: 2 }]);
    });

    it('usa só os registros do período, mesmo que a semana comece antes', async () => {
      await createWeight(60, '2026-01-06T12:00:00Z');
      await createWeight(70, '2026-01-07T12:00:00Z');

      const res = await averages('weight', { from: '2026-01-07', to: '2026-01-31' }).expect(200);
      expect(res.body.weeks).toEqual([{ weekStart: '2026-01-05', average: 70, count: 1 }]);
    });

    it('ignora outros tipos e outro paciente', async () => {
      const bruno = await createUser(app);
      await create('weight', { occurredAt: NOON, value: 90 }, bruno);
      await createGlucose(100, true);

      const res = await averages('weight').expect(200);
      expect(res.body.weeks).toEqual([]);
    });

    it.each(['', 'type=symptom', 'type=dose', 'type=weight&type=glucose'])(
      'recusa a consulta "%s"',
      async (query) => {
        const res = await request(app.getHttpServer())
          .get(`/patients/${ana.user.id}/reports/weekly-averages?${query}`)
          .set('Authorization', `Bearer ${ana.token}`)
          .expect(400);

        expect(res.body.error.details[0].path).toBe('type');
      },
    );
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

  describe.each(['adherence', 'out-of-range', 'weekly-averages'])('acesso a %s', (name) => {
    // Só as médias usam o `type`; os outros relatórios o ignoram.
    const query = { ...january, type: 'weight' };

    it('abre para o cuidador só enquanto o vínculo está aceito', async () => {
      const { carla, linkId } = await linkCaregiver();
      await report(name, query, carla).expect(200);

      await request(app.getHttpServer())
        .post(`/care-links/${linkId}/revoke`)
        .set('Authorization', `Bearer ${ana.token}`)
        .expect(200);

      await report(name, query, carla).expect(404).expect(patientNotFound);
    });

    it('esconde de quem não tem vínculo', async () => {
      const bruno = await createUser(app);
      const davi = await createUser(app, { role: 'caregiver' });

      await report(name, query, bruno).expect(404).expect(patientNotFound);
      await report(name, query, davi).expect(404).expect(patientNotFound);
    });

    it('exige token', () =>
      request(app.getHttpServer()).get(`/patients/${ana.user.id}/reports/${name}`).expect(401));
  });
});
