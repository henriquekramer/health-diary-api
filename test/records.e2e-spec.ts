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

/** Um corpo válido de cada tipo, sem os campos comuns. */
const examples = {
  'blood-pressure': { systolic: 120, diastolic: 80 },
  glucose: { value: 95, fasting: true },
  weight: { value: 70.5 },
  symptom: { description: 'Dor de cabeça', intensity: 4 },
  dose: { medicationName: 'Losartana', status: 'taken' },
};
type ExampleType = keyof typeof examples;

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

  describe('POST /patients/:patientId/records/<type>', () => {
    const occurredAt = '2026-01-10T11:00:00.000Z';

    it.each(Object.entries(examples))('cria %s só com os campos do tipo', async (type, fields) => {
      const others = Object.assign({}, ...Object.values(examples));

      const res = await create(type, { ...others, ...fields, occurredAt }).expect(201);

      const common = { id: expect.any(String), createdAt: expect.any(String), occurredAt };
      expect(res.body).toEqual({ ...common, type, ...fields });

      const saved = await recordsCollection().findOne({ _id: new Types.ObjectId(res.body.id) });
      expect(Object.keys(saved ?? {}).sort()).toEqual(
        [
          '_id',
          '__v',
          'patientId',
          'type',
          'occurredAt',
          'createdAt',
          ...Object.keys(fields),
        ].sort(),
      );
    });

    it.each<[ExampleType, object]>([
      ['blood-pressure', { systolic: 50, diastolic: 20 }],
      ['blood-pressure', { systolic: 300, diastolic: 200 }],
      ['blood-pressure', { systolic: 81, diastolic: 80 }],
      ['glucose', { value: 10 }],
      ['glucose', { value: 1000 }],
      ['weight', { value: 1 }],
      ['weight', { value: 500 }],
      ['symptom', { intensity: 1 }],
      ['symptom', { intensity: 10 }],
      ['dose', { status: 'skipped' }],
    ])('aceita %s com %j', async (type, change) => {
      await create(type, { occurredAt, ...examples[type], ...change }).expect(201);
    });

    it.each<[ExampleType, string, object]>([
      ['blood-pressure', 'systolic', { systolic: 49, diastolic: 40 }],
      ['blood-pressure', 'systolic', { systolic: 301 }],
      ['blood-pressure', 'systolic', { systolic: 120.5 }],
      ['blood-pressure', 'diastolic', { diastolic: 19 }],
      ['blood-pressure', 'diastolic', { systolic: 250, diastolic: 201 }],
      ['blood-pressure', 'diastolic', { systolic: 80, diastolic: 80 }],
      ['blood-pressure', 'diastolic', { systolic: 80, diastolic: 120 }],
      ['weight', 'value', { value: 0.9 }],
      ['weight', 'value', { value: 500.1 }],
      ['weight', 'value', { value: 70.55 }],
      ['weight', 'value', { value: 1e-7 }],
      ['weight', 'value', { value: '70' }],
      ['symptom', 'description', { description: '  ' }],
      ['symptom', 'description', { description: 'a'.repeat(501) }],
      ['symptom', 'intensity', { intensity: 0 }],
      ['symptom', 'intensity', { intensity: 11 }],
      ['symptom', 'intensity', { intensity: 5.5 }],
      ['dose', 'medicationName', { medicationName: '' }],
      ['dose', 'medicationName', { medicationName: 'a'.repeat(101) }],
      ['dose', 'status', { status: 'late' }],
    ])('recusa %s com %s inválido (caso %#)', async (type, path, change) => {
      const res = await create(type, { occurredAt, ...examples[type], ...change }).expect(400);

      const paths = res.body.error.details.map((detail: { path: string }) => detail.path);
      expect(new Set(paths)).toEqual(new Set([path]));
    });

    it('tira os espaços das pontas dos textos', async () => {
      const symptom = await create('symptom', {
        occurredAt,
        description: ' Tontura ',
        intensity: 3,
      }).expect(201);
      const dose = await create('dose', {
        occurredAt,
        medicationName: ' Losartana ',
        status: 'taken',
      }).expect(201);

      expect(symptom.body.description).toBe('Tontura');
      expect(dose.body.medicationName).toBe('Losartana');
    });

    it('recusa um tipo que não existe', async () => {
      await create('mood', { occurredAt }).expect(404);
    });
  });

  describe('GET e DELETE /patients/:patientId/records/:id', () => {
    const recordNotFound = { error: { code: 'NOT_FOUND', message: 'Registro não encontrado.' } };

    function send(
      method: 'get' | 'delete',
      id: string,
      { patientId = ana.user.id, token = ana.token }: { patientId?: string; token?: string } = {},
    ) {
      return request(app.getHttpServer())
        [method](`/patients/${patientId}/records/${id}`)
        .set('Authorization', `Bearer ${token}`);
    }

    it.each(Object.entries(examples))('mostra %s igual à criação', async (type, fields) => {
      const body = { ...fields, occurredAt: glucose.occurredAt, notes: 'anotação' };
      const created = await create(type, body).expect(201);

      await send('get', created.body.id).expect(200).expect(created.body);
    });

    it('apaga só o registro pedido', async () => {
      const first = await create('glucose', glucose).expect(201);
      const second = await create('glucose', glucose).expect(201);

      const res = await send('delete', first.body.id).expect(204);

      expect(res.text).toBe('');
      await send('get', first.body.id).expect(404).expect(recordNotFound);
      await send('delete', first.body.id).expect(404).expect(recordNotFound);
      await send('get', second.body.id).expect(200);
    });

    it('não mostra nem apaga registro de outro paciente', async () => {
      const bruno = await createUser(app);
      const { body } = await create('glucose', glucose, {
        patientId: bruno.user.id,
        token: bruno.token,
      }).expect(201);

      for (const method of ['get', 'delete'] as const) {
        // Com o próprio id na rota, o guard deixa passar; quem barra é a busca pelo dono.
        await send(method, body.id).expect(404).expect(recordNotFound);
        await send(method, body.id, { patientId: bruno.user.id })
          .expect(404)
          .expect(patientNotFound);
      }
      expect(await recordsCollection().countDocuments()).toBe(1);
    });

    it.each(['get', 'delete'] as const)('recusa id malformado em %s', async (method) => {
      const res = await send(method, 'abc').expect(400);

      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details[0].path).toBe('id');
    });

    it.each(['get', 'delete'] as const)('exige token em %s', async (method) => {
      const { body } = await create('glucose', glucose).expect(201);

      await request(app.getHttpServer())
        [method](`/patients/${ana.user.id}/records/${body.id}`)
        .expect(401);
    });
  });

  describe('acesso', () => {
    it('responde o mesmo 404 para paciente alheio, inexistente ou id malformado', async () => {
      const bruno = await createUser(app);

      for (const patientId of [bruno.user.id, new Types.ObjectId().toString(), 'abc']) {
        // Corpo vazio: o acesso é decidido antes da validação.
        for (const type of Object.keys(examples)) {
          await create(type, {}, { patientId }).expect(404).expect(patientNotFound);
        }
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

  it('tem índice por paciente e data, com desempate pelo id', async () => {
    const indexes = await recordsCollection().indexes();

    expect(indexes.map((index) => index.key)).toContainEqual({
      patientId: 1,
      occurredAt: -1,
      _id: -1,
    });
  });
});
