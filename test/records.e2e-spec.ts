import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { type Connection, Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const patientNotFound = { error: { code: 'NOT_FOUND', message: 'Paciente não encontrado.' } };
const glucose = { occurredAt: '2026-01-10T08:00:00-03:00', value: 95, fasting: true };

describe('Registros (e2e)', () => {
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

  function recordsCollection() {
    return app.get<Connection>(getConnectionToken()).collection('records');
  }

  /** Cria um registro em nome da Ana, a menos que outro paciente ou token seja informado. */
  function create(
    type: string,
    body: object,
    { patientId = ana.user.id, token = ana.token }: { patientId?: string; token?: string } = {},
  ) {
    return request(app.getHttpServer())
      .post(`/patients/${patientId}/records/${type}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  describe('POST /patients/:patientId/records/glucose', () => {
    it('cria o registro e devolve a data em UTC', async () => {
      const res = await create('glucose', { ...glucose, notes: ' antes do café ' }).expect(201);

      expect(res.body).toEqual({
        id: expect.any(String),
        type: 'glucose',
        occurredAt: '2026-01-10T11:00:00.000Z',
        value: 95,
        fasting: true,
        notes: 'antes do café',
        createdAt: expect.any(String),
      });
    });

    it('omite notes quando não foi enviado', async () => {
      const res = await create('glucose', glucose).expect(201);

      expect(res.body).not.toHaveProperty('notes');
    });

    it('grava o dono e a data com os tipos do banco', async () => {
      const res = await create('glucose', glucose).expect(201);

      const saved = await recordsCollection().findOne({ _id: new Types.ObjectId(res.body.id) });
      expect(saved).toMatchObject({
        patientId: new Types.ObjectId(ana.user.id),
        type: 'glucose',
        occurredAt: new Date('2026-01-10T11:00:00Z'),
      });
    });

    it('aponta cada campo que falta', async () => {
      const res = await create('glucose', {}).expect(400);

      const paths = res.body.error.details.map((detail: { path: string }) => detail.path);
      expect(new Set(paths)).toEqual(new Set(['occurredAt', 'value', 'fasting']));
    });

    it.each([
      { occurredAt: new Date(Date.now() + 86_400_000).toISOString() },
      { fasting: 'false' },
      { value: 9 },
      { value: 1001 },
      { value: 95.5 },
      { notes: null },
      { notes: '  ' },
    ])('recusa %j', async (change) => {
      const res = await create('glucose', { ...glucose, ...change }).expect(400);

      const [path] = Object.keys(change);
      expect(res.body.error.details[0].path).toBe(path);
    });

    it('limita notes a 1000 caracteres', async () => {
      await create('glucose', { ...glucose, notes: 'a'.repeat(1000) }).expect(201);
      await create('glucose', { ...glucose, notes: 'a'.repeat(1001) }).expect(400);
    });

    it('ignora no corpo o tipo, o dono e campos de outro tipo', async () => {
      const bruno = await createUser(app);
      const extra = { type: 'weight', patientId: bruno.user.id, systolic: 120 };

      const res = await create('glucose', { ...glucose, ...extra }).expect(201);

      const saved = await recordsCollection().findOne({ _id: new Types.ObjectId(res.body.id) });
      expect(saved).toMatchObject({
        type: 'glucose',
        patientId: new Types.ObjectId(ana.user.id),
      });
      expect(saved).not.toHaveProperty('systolic');
    });
  });

  describe('acesso', () => {
    it('responde o mesmo 404 para paciente alheio, inexistente ou id malformado', async () => {
      const bruno = await createUser(app);

      for (const patientId of [bruno.user.id, new Types.ObjectId().toString(), 'abc']) {
        // Corpo vazio: o acesso é decidido antes da validação.
        await create('glucose', {}, { patientId }).expect(404).expect(patientNotFound);
      }
      expect(await recordsCollection().countDocuments()).toBe(0);
    });

    it('não deixa cuidador ter registros', async () => {
      const { token, user } = await createUser(app, { role: 'caregiver' });

      await create('glucose', glucose, { patientId: user.id, token })
        .expect(404)
        .expect(patientNotFound);
    });

    it('exige token', async () => {
      await request(app.getHttpServer())
        .post(`/patients/${ana.user.id}/records/glucose`)
        .send(glucose)
        .expect(401);
    });
  });

  it('tem índice por paciente e data', async () => {
    const indexes = await recordsCollection().indexes();

    expect(indexes.map((index) => index.key)).toContainEqual({ patientId: 1, occurredAt: -1 });
  });
});
