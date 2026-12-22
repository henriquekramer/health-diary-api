import type { INestApplication } from '@nestjs/common';
import { Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import type { RecordDto } from '../src/records/dto/record.dto.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const patientNotFound = { error: { code: 'NOT_FOUND', message: 'Paciente não encontrado.' } };

describe('Linha do tempo (e2e)', () => {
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

  async function create(type: string, body: object, { user, token } = ana): Promise<RecordDto> {
    const res = await request(app.getHttpServer())
      .post(`/patients/${user.id}/records/${type}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body)
      .expect(201);
    return res.body;
  }

  function createWeight(occurredAt: string, owner = ana) {
    return create('weight', { occurredAt, value: 70 }, owner);
  }

  function list(query = '', { patientId = ana.user.id, token = ana.token } = {}) {
    return request(app.getHttpServer())
      .get(`/patients/${patientId}/records${query}`)
      .set('Authorization', `Bearer ${token}`);
  }

  it('responde uma página vazia sem registros', async () => {
    await list().expect(200).expect({ records: [], page: 1, limit: 20, total: 0 });
  });

  it('traz os cinco tipos, do mais recente ao mais antigo', async () => {
    const third = await create('weight', { occurredAt: '2026-01-03T10:00:00Z', value: 70.5 });
    const first = await create('blood-pressure', {
      occurredAt: '2026-01-01T10:00:00Z',
      systolic: 120,
      diastolic: 80,
    });
    const fifth = await create('dose', {
      occurredAt: '2026-01-05T10:00:00Z',
      medicationName: 'Losartana',
      status: 'taken',
      notes: 'com água',
    });
    const second = await create('glucose', {
      occurredAt: '2026-01-02T10:00:00Z',
      value: 95,
      fasting: true,
    });
    const fourth = await create('symptom', {
      occurredAt: '2026-01-04T10:00:00Z',
      description: 'Tontura',
      intensity: 3,
    });

    await list()
      .expect(200)
      .expect({ records: [fifth, fourth, third, second, first], page: 1, limit: 20, total: 5 });
  });

  it('divide em páginas', async () => {
    const created: RecordDto[] = [];
    for (const day of [5, 4, 3, 2, 1])
      created.push(await createWeight(`2026-01-0${day}T10:00:00Z`));

    const pages = [created.slice(0, 2), created.slice(2, 4), created.slice(4), []];
    for (const [index, records] of pages.entries()) {
      const page = index + 1;
      await list(`?limit=2&page=${page}`).expect(200).expect({ records, page, limit: 2, total: 5 });
    }
  });

  it('não repete nem perde registros do mesmo instante', async () => {
    const created: string[] = [];
    for (let i = 0; i < 5; i++) created.push((await createWeight('2026-01-01T10:00:00Z')).id);

    const listed: string[] = [];
    for (const page of [1, 2, 3]) {
      const res = await list(`?limit=2&page=${page}`).expect(200);
      listed.push(...res.body.records.map((record: RecordDto) => record.id));
    }

    // Empate na data: vale o criado por último.
    expect(listed).toEqual(created.toReversed());
  });

  it('filtra por tipo, inclusive no total', async () => {
    await createWeight('2026-01-01T10:00:00Z');
    const body = { occurredAt: '2026-01-02T10:00:00Z', value: 95, fasting: true };
    const glucose = await create('glucose', body);

    await list('?type=glucose')
      .expect(200)
      .expect({ records: [glucose], page: 1, limit: 20, total: 1 });
    await list('?type=dose').expect(200).expect({ records: [], page: 1, limit: 20, total: 0 });
  });

  it('não mostra nem conta registros de outro paciente', async () => {
    const bruno = await createUser(app);
    await createWeight('2026-01-01T10:00:00Z', bruno);
    const mine = await createWeight('2026-01-02T10:00:00Z');

    const res = await list().expect(200);

    expect(res.body).toMatchObject({ records: [mine], total: 1 });
  });

  it('aceita os limites da paginação e ignora parâmetro desconhecido', async () => {
    await list('?page=10000&limit=100&foo=1')
      .expect(200)
      .expect({ records: [], page: 10000, limit: 100, total: 0 });
  });

  it.each([
    ['page', '?page=0'],
    ['page', '?page=-1'],
    ['page', '?page=1.5'],
    ['page', '?page=abc'],
    ['page', '?page='],
    ['page', '?page=10001'],
    ['page', '?page=1&page=2'],
    ['limit', '?limit=0'],
    ['limit', '?limit=101'],
    ['limit', '?limit='],
    ['type', '?type=mood'],
    ['type', '?type='],
    ['type', '?type=glucose&type=weight'],
  ])('recusa %s em %s', async (path, query) => {
    const res = await list(query).expect(400);

    const paths = res.body.error.details.map((detail: { path: string }) => detail.path);
    expect(new Set(paths)).toEqual(new Set([path]));
  });

  it('só o próprio paciente lista', async () => {
    const bruno = await createUser(app);
    const carla = await createUser(app, { role: 'caregiver' });

    for (const patientId of [bruno.user.id, new Types.ObjectId().toString(), 'abc']) {
      await list('?page=0', { patientId }).expect(404).expect(patientNotFound);
    }
    await list('', { patientId: carla.user.id, token: carla.token })
      .expect(404)
      .expect(patientNotFound);
    await request(app.getHttpServer()).get(`/patients/${ana.user.id}/records`).expect(401);
  });
});
