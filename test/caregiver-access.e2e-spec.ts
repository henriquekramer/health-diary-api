import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const patientNotFound = { error: { code: 'NOT_FOUND', message: 'Paciente não encontrado.' } };
const readOnly = {
  error: { code: 'FORBIDDEN', message: 'Cuidadores só podem ler os registros.' },
};
const weight = { occurredAt: '2026-01-10T12:00:00Z', value: 70 };
const RECORD_TYPES = ['blood-pressure', 'glucose', 'weight', 'symptom', 'dose'];

describe('Acesso do cuidador (e2e)', () => {
  let app: INestApplication<App>;
  let ana: LoginResponseDto;
  let carla: LoginResponseDto;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    ana = await createUser(app);
    carla = await createUser(app, { role: 'caregiver' });
  });

  afterAll(async () => {
    await app?.close();
  });

  function send(
    method: 'get' | 'post' | 'delete',
    path: string,
    { token }: LoginResponseDto,
    body?: object,
  ) {
    return request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  function recordsOf({ user }: LoginResponseDto) {
    return `/patients/${user.id}/records`;
  }

  async function createWeight(patient = ana, body = weight) {
    return (await send('post', `${recordsOf(patient)}/weight`, patient, body).expect(201)).body;
  }

  /** Convida a Carla em nome do paciente e devolve o id do vínculo. */
  async function invite(patient = ana): Promise<string> {
    const { email } = carla.user;
    return (await send('post', '/care-links', patient, { email }).expect(201)).body.id;
  }

  async function link(patient = ana): Promise<string> {
    const id = await invite(patient);
    await send('post', `/care-links/${id}/accept`, carla).expect(200);
    return id;
  }

  async function expectNoAccess(patient = ana) {
    const { id } = await createWeight(patient);
    const path = recordsOf(patient);

    await send('get', path, carla).expect(404).expect(patientNotFound);
    await send('get', `${path}/${id}`, carla).expect(404).expect(patientNotFound);
    await send('post', `${path}/weight`, carla, weight).expect(404).expect(patientNotFound);
    await send('delete', `${path}/${id}`, carla).expect(404).expect(patientNotFound);
  }

  describe('com vínculo aceito', () => {
    it('lista e abre os registros do paciente', async () => {
      const record = await createWeight();
      await link();

      await send('get', recordsOf(ana), carla)
        .expect(200)
        .expect({ records: [record], page: 1, limit: 20, total: 1 });
      await send('get', `${recordsOf(ana)}/${record.id}`, carla)
        .expect(200)
        .expect(record);
    });

    it('não cria nem apaga registros', async () => {
      const record = await createWeight();
      await link();

      for (const type of RECORD_TYPES) {
        // Corpo vazio: a recusa vem antes da validação.
        await send('post', `${recordsOf(ana)}/${type}`, carla, {})
          .expect(403)
          .expect(readOnly);
      }
      await send('post', `${recordsOf(ana)}/weight`, carla, weight)
        .expect(403)
        .expect(readOnly);
      await send('delete', `${recordsOf(ana)}/${record.id}`, carla)
        .expect(403)
        .expect(readOnly);

      const { body } = await send('get', recordsOf(ana), ana);
      expect(body.records).toEqual([record]);
    });

    it('vê os dias no fuso do paciente, e não no seu', async () => {
      const tokyo = await createUser(app, { timezone: 'Asia/Tokyo' });
      await link(tokyo);
      // 10 de janeiro em Tóquio; ainda dia 9 em São Paulo, o fuso da Carla.
      const record = await createWeight(tokyo, { ...weight, occurredAt: '2026-01-09T20:00:00Z' });

      const day = (date: string) => `${recordsOf(tokyo)}?from=${date}&to=${date}`;
      const tenth = await send('get', day('2026-01-10'), carla).expect(200);
      const ninth = await send('get', day('2026-01-09'), carla).expect(200);

      expect(tenth.body.records).toEqual([record]);
      expect(ninth.body.records).toEqual([]);
    });

    it('não alcança outro paciente', async () => {
      const bruno = await createUser(app);
      await link(ana);

      await expectNoAccess(bruno);
    });

    it('não abre pelo paciente vinculado o registro de outro', async () => {
      const bruno = await createUser(app);
      const record = await createWeight(bruno);
      await link(ana);

      await send('get', `${recordsOf(ana)}/${record.id}`, carla)
        .expect(404)
        .expect({ error: { code: 'NOT_FOUND', message: 'Registro não encontrado.' } });
    });

    it('perde o acesso assim que o paciente revoga, com o mesmo token', async () => {
      const id = await link();
      await send('get', recordsOf(ana), carla).expect(200);

      await send('post', `/care-links/${id}/revoke`, ana).expect(200);

      await expectNoAccess();
    });
  });

  describe('sem vínculo aceito', () => {
    it('não acessa sem convite', () => expectNoAccess());

    it('não acessa com o convite pendente', async () => {
      await invite();
      await expectNoAccess();
    });

    it('não acessa com o convite recusado', async () => {
      const id = await invite();
      await send('post', `/care-links/${id}/decline`, carla).expect(200);
      await expectNoAccess();
    });

    it('não usa o vínculo de outro cuidador', async () => {
      const davi = await createUser(app, { role: 'caregiver' });
      await link();

      await send('get', recordsOf(ana), davi).expect(404).expect(patientNotFound);
    });

    it('responde o mesmo 404 a qualquer id que não é de um paciente seu', async () => {
      const ids = [carla.user.id, '0123456789abcdef01234567', 'abc', 'doze-letras!'];

      for (const id of ids) {
        const path = `/patients/${id}/records`;
        await send('get', path, carla).expect(404).expect(patientNotFound);
        await send('post', `${path}/weight`, carla, weight).expect(404).expect(patientNotFound);
      }
    });
  });

  it('outro paciente continua sem acesso', async () => {
    const bruno = await createUser(app);
    await link(bruno);

    await send('get', recordsOf(ana), bruno).expect(404).expect(patientNotFound);
  });
});
