import { Logger, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { createTestApp } from './create-test-app.js';
import { createUser } from './create-user.js';
import { resetDatabase } from './reset-database.js';

const NOON = '2026-01-10T12:00:00Z';
const HIGH = { systolic: 150, diastolic: 80 };

describe('Avisos (e2e)', () => {
  let app: INestApplication<App>;
  let ana: LoginResponseDto;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    ana = await createUser(app);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  /** Cria um registro e devolve o id dele. */
  async function create(type: string, body: object, { user, token } = ana): Promise<string> {
    const res = await request(app.getHttpServer())
      .post(`/patients/${user.id}/records/${type}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ occurredAt: NOON, ...body })
      .expect(201);
    return res.body.id;
  }

  function list(query: object = {}, reader = ana) {
    return request(app.getHttpServer())
      .get('/notifications')
      .query(query)
      .set('Authorization', `Bearer ${reader.token}`);
  }

  function post(path: string, { token }: LoginResponseDto, body: object = {}) {
    return request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  /** O paciente convida o cuidador; devolve o id do vínculo, ainda pendente. */
  async function invite(caregiver: LoginResponseDto, patient = ana): Promise<string> {
    const { email } = caregiver.user;
    return (await post('/care-links', patient, { email }).expect(201)).body.id;
  }

  async function link(caregiver: LoginResponseDto, patient = ana): Promise<string> {
    const id = await invite(caregiver, patient);
    await post(`/care-links/${id}/accept`, caregiver).expect(200);
    return id;
  }

  /** Os registros dos avisos que a pessoa vê, conferindo que o `total` acompanha. */
  async function recordsSeenBy(reader: LoginResponseDto): Promise<string[]> {
    const { body } = await list({}, reader).expect(200);
    expect(body.total).toBe(body.notifications.length);
    return body.notifications.map((item: { recordId: string }) => item.recordId);
  }

  describe('ao criar um registro', () => {
    it.each([
      ['pressão alta', 'blood-pressure', HIGH],
      ['pressão baixa', 'blood-pressure', { systolic: 85, diastolic: 65 }],
      ['glicemia alta em jejum', 'glucose', { value: 150, fasting: true }],
      ['glicemia baixa', 'glucose', { value: 60, fasting: false }],
    ])('avisa o paciente de %s, sem mostrar o valor', async (_name, type, body) => {
      const recordId = await create(type, body);

      const res = await list().expect(200);
      expect(res.body).toEqual({
        notifications: [
          {
            id: expect.any(String),
            patient: { id: ana.user.id, name: ana.user.name },
            recordId,
            recordType: type,
            createdAt: expect.any(String),
            readAt: null,
          },
        ],
        page: 1,
        limit: 20,
        total: 1,
      });
    });

    it('não avisa de medição dentro da meta nem de outros tipos', async () => {
      await create('blood-pressure', { systolic: 120, diastolic: 80 });
      await create('glucose', { value: 150, fasting: false });
      await create('weight', { value: 300 });
      await create('symptom', { description: 'Tontura', intensity: 10 });
      await create('dose', { medicationName: 'Losartana', status: 'skipped' });

      await list().expect(200).expect({ notifications: [], page: 1, limit: 20, total: 0 });
    });

    it('usa as metas do momento: mudar depois não cria nem apaga avisos', async () => {
      const setHighSystolic = (highSystolic: number) =>
        request(app.getHttpServer())
          .patch('/users/me')
          .set('Authorization', `Bearer ${ana.token}`)
          .send({ targets: { highSystolic } })
          .expect(200);

      const old = await create('blood-pressure', HIGH);
      await setHighSystolic(160);
      await create('blood-pressure', HIGH);
      await setHighSystolic(120);

      const res = await list().expect(200);
      expect(res.body.notifications.map((item: { recordId: string }) => item.recordId)).toEqual([
        old,
      ]);
    });

    it('grava o registro mesmo se o aviso falhar', async () => {
      const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const service = app.get(NotificationsService);
      vi.spyOn(service, 'notifyIfOutOfTarget').mockRejectedValueOnce(new Error('falha'));

      const id = await create('blood-pressure', HIGH);

      await request(app.getHttpServer())
        .get(`/patients/${ana.user.id}/records/${id}`)
        .set('Authorization', `Bearer ${ana.token}`)
        .expect(200);
      expect((await list().expect(200)).body.total).toBe(0);
      expect(logged).toHaveBeenCalled();
    });
  });

  describe('cuidadores', () => {
    let carla: LoginResponseDto;

    beforeEach(async () => {
      carla = await createUser(app, { role: 'caregiver', name: 'Carla Souza' });
    });

    it('avisa cada cuidador com vínculo aceito, com o nome do paciente', async () => {
      const davi = await createUser(app, { role: 'caregiver', name: 'Davi Reis' });
      await link(carla);
      await link(davi);

      const recordId = await create('blood-pressure', HIGH);

      const ids = [];
      for (const reader of [ana, carla, davi]) {
        const { body } = await list({}, reader).expect(200);
        expect(body.total).toBe(1);
        expect(body.notifications[0]).toMatchObject({
          recordId,
          patient: { id: ana.user.id, name: ana.user.name },
        });
        ids.push(body.notifications[0].id);
      }
      // Um aviso para cada pessoa, e não um só dividido entre elas.
      expect(new Set(ids).size).toBe(3);
    });

    it.each(['pending', 'declined', 'revoked'])('não avisa com o vínculo %s', async (status) => {
      const id = status === 'revoked' ? await link(carla) : await invite(carla);
      if (status === 'declined') await post(`/care-links/${id}/decline`, carla).expect(200);
      if (status === 'revoked') await post(`/care-links/${id}/revoke`, ana).expect(200);

      await create('blood-pressure', HIGH);

      // Só com o vínculo aceito um aviso gravado por engano apareceria na lista.
      if (status === 'pending') await post(`/care-links/${id}/accept`, carla).expect(200);
      else await link(carla);
      expect(await recordsSeenBy(carla)).toEqual([]);
    });

    it('ao revogar, esconde os avisos daquele paciente e mantém os dos outros', async () => {
      const bruno = await createUser(app);
      const linkId = await link(carla);
      await link(carla, bruno);
      const fromAna = await create('blood-pressure', HIGH);
      const fromBruno = await create('blood-pressure', HIGH, bruno);
      expect(await recordsSeenBy(carla)).toEqual([fromBruno, fromAna]);

      await post(`/care-links/${linkId}/revoke`, ana).expect(200);

      expect(await recordsSeenBy(carla)).toEqual([fromBruno]);
      expect(await recordsSeenBy(ana)).toEqual([fromAna]);
    });

    it('ao refazer o vínculo, volta a mostrar os antigos, sem os do intervalo', async () => {
      const linkId = await link(carla);
      const before = await create('blood-pressure', HIGH);
      await post(`/care-links/${linkId}/revoke`, ana).expect(200);
      await create('blood-pressure', HIGH);

      await link(carla);
      const after = await create('blood-pressure', HIGH);

      expect(await recordsSeenBy(carla)).toEqual([after, before]);
    });
  });

  describe('GET /notifications', () => {
    it('mostra só os do próprio paciente, do mais recente ao mais antigo, em páginas', async () => {
      const bruno = await createUser(app);
      const first = await create('blood-pressure', HIGH);
      await create('blood-pressure', HIGH, bruno);
      const second = await create('glucose', { value: 60, fasting: true });
      const third = await create('blood-pressure', HIGH);

      const pages = [[third, second], [first], []];
      for (const [index, expected] of pages.entries()) {
        const { body } = await list({ page: index + 1, limit: 2 }).expect(200);

        expect(body).toMatchObject({ page: index + 1, limit: 2, total: 3 });
        expect(body.notifications.map((item: { recordId: string }) => item.recordId)).toEqual(
          expected,
        );
      }
    });

    it('exige token', () => request(app.getHttpServer()).get('/notifications').expect(401));

    it.each([
      ['page', { page: 0 }],
      ['page', { page: 'abc' }],
      ['limit', { limit: 101 }],
      ['limit', { limit: [1, 2] }],
    ])('recusa %s inválido: %j', async (path, query) => {
      const res = await list(query).expect(400);
      expect(res.body.error.details[0].path).toBe(path);
    });
  });
});
