import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { Notification } from '../src/notifications/notification.schema.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seed } from '../src/seed/seeder.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

describe('Seed (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function login(name: keyof typeof DEMO_ACCOUNTS): Promise<LoginResponseDto> {
    const { email } = DEMO_ACCOUNTS[name];
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: DEMO_PASSWORD })
      .expect(200);
    return res.body;
  }

  function notificationModel() {
    return app.get<Model<Notification>>(getModelToken(Notification.name));
  }

  function get(path: string, { token }: LoginResponseDto) {
    return request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`);
  }

  it('cria os vínculos: Carla lê os registros de Ana, e o convite de Bruno fica pendente', async () => {
    await seed(app);
    const [ana, bruno, carla] = [await login('ana'), await login('bruno'), await login('carla')];

    const { body } = await get(`/patients/${ana.user.id}/records`, carla).expect(200);
    expect(body.total).toBeGreaterThan(0);

    await get(`/patients/${bruno.user.id}/records`, carla).expect(404);
    for (const reader of [ana, carla]) {
      expect((await get('/notifications', reader).expect(200)).body.total).toBeGreaterThan(0);
    }
    const links = await get('/care-links', carla).expect(200);
    expect(links.body.map((link: { status: string }) => link.status).sort()).toEqual([
      'accepted',
      'pending',
    ]);
  });

  it('dá o que mostrar em cada relatório', async () => {
    await seed(app);
    const ana = await login('ana');
    const reports = `/patients/${ana.user.id}/reports`;

    const adherence = await get(`${reports}/adherence`, ana).expect(200);
    expect(adherence.body.percentage).toBeGreaterThan(50);
    expect(adherence.body.percentage).toBeLessThan(100);

    const { body } = await get(`${reports}/out-of-range`, ana).expect(200);
    const days: { bloodPressure: number; glucose: number }[] = body.days;
    expect(days.some((day) => day.bloodPressure > 0)).toBe(true);
    expect(days.some((day) => day.glucose > 0)).toBe(true);
    // Fora da meta é exceção, não a regra.
    expect(days.length).toBeLessThan(15);

    for (const type of ['weight', 'blood-pressure', 'glucose']) {
      const averages = await get(`${reports}/weekly-averages?type=${type}`, ana).expect(200);
      expect(averages.body.weeks.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('cria os cinco tipos, sem nenhum registro no futuro', async () => {
    await seed(app);
    const ana = await login('ana');

    for (const type of ['blood-pressure', 'glucose', 'weight', 'symptom', 'dose']) {
      const { body } = await get(`/patients/${ana.user.id}/records?type=${type}`, ana).expect(200);
      expect(body.total).toBeGreaterThan(0);
      expect(Date.parse(body.records[0].occurredAt)).toBeLessThanOrEqual(Date.now());
    }
  });

  it('rodar de novo recria os mesmos dados e preserva os de outras contas', async () => {
    await seed(app);
    const before = await login('ana');
    const first = await get(`/patients/${before.user.id}/records`, before).expect(200);
    const notificationsBefore = await notificationModel().countDocuments();
    expect(notificationsBefore).toBeGreaterThan(0);

    // Outra conta, com um registro e um convite para a própria Carla.
    const other = await createUser(app);
    const server = app.getHttpServer();
    await request(server)
      .post(`/patients/${other.user.id}/records/weight`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ occurredAt: '2026-01-10T12:00:00Z', value: 70 })
      .expect(201);
    await request(server)
      .post('/care-links')
      .set('Authorization', `Bearer ${other.token}`)
      .send({ email: DEMO_ACCOUNTS.carla.email })
      .expect(201);

    await seed(app);

    const ana = await login('ana');
    const second = await get(`/patients/${ana.user.id}/records`, ana).expect(200);
    expect(second.body.total).toBe(first.body.total);
    expect((await get('/care-links', ana).expect(200)).body).toHaveLength(1);
    // Conta no banco, e não pela API, para enxergar avisos que tenham sobrado das contas antigas.
    expect(await notificationModel().countDocuments()).toBe(notificationsBefore);

    const otherRecords = await get(`/patients/${other.user.id}/records`, other).expect(200);
    expect(otherRecords.body.total).toBe(1);
    expect((await get('/care-links', other).expect(200)).body).toHaveLength(1);
  });
});
