import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { LoginResponseDto } from '../src/auth/dto/login.dto.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { ErrorReporter } from '../src/observability/error-reporter.js';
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

  /** O aviso mais recente que a pessoa vê. */
  async function latest(reader: LoginResponseDto) {
    return (await list({}, reader).expect(200)).body.notifications[0];
  }

  function markAsRead(id: string, reader = ana) {
    return post(`/notifications/${id}/read`, reader);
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
      const report = vi.spyOn(app.get(ErrorReporter), 'report');
      const error = new Error('falha');
      vi.spyOn(app.get(NotificationsService), 'notifyIfOutOfTarget').mockRejectedValueOnce(error);

      const id = await create('blood-pressure', HIGH);

      await request(app.getHttpServer())
        .get(`/patients/${ana.user.id}/records/${id}`)
        .set('Authorization', `Bearer ${ana.token}`)
        .expect(200);
      expect((await list().expect(200)).body.total).toBe(0);
      expect(report).toHaveBeenCalledExactlyOnceWith(error);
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

  describe('POST /notifications/:id/read', () => {
    let carla: LoginResponseDto;
    let linkId: string;

    beforeEach(async () => {
      carla = await createUser(app, { role: 'caregiver' });
      linkId = await link(carla);
      await create('blood-pressure', HIGH);
    });

    it('marca como lido e, ao repetir, mantém a data da primeira leitura', async () => {
      const unread = await latest(ana);

      const { body: read } = await markAsRead(unread.id).expect(200);
      expect(read).toEqual({ ...unread, readAt: expect.any(String) });
      expect(Date.now() - Date.parse(read.readAt)).toBeLessThan(5000);

      await markAsRead(unread.id).expect(200).expect(read);
      expect(await latest(ana)).toEqual(read);
    });

    it('vale só para quem leu', async () => {
      await markAsRead((await latest(ana)).id).expect(200);
      expect((await latest(carla)).readAt).toBeNull();

      await markAsRead((await latest(carla)).id, carla).expect(200);
      expect((await latest(carla)).readAt).not.toBeNull();
    });

    it('responde 404 para aviso de outra pessoa ou inexistente', async () => {
      const notFound = { error: { code: 'NOT_FOUND', message: 'Aviso não encontrado.' } };

      await markAsRead((await latest(carla)).id, ana)
        .expect(404)
        .expect(notFound);
      await markAsRead((await latest(ana)).id, carla)
        .expect(404)
        .expect(notFound);
      await markAsRead('0'.repeat(24)).expect(404).expect(notFound);
      expect((await latest(carla)).readAt).toBeNull();
    });

    it('responde 404 ao cuidador depois de revogado o vínculo', async () => {
      const { id } = await latest(carla);
      await post(`/care-links/${linkId}/revoke`, ana).expect(200);

      await markAsRead(id, carla).expect(404);
    });

    it('recusa id malformado e exige token', async () => {
      await markAsRead('abc').expect(400);
      await request(app.getHttpServer())
        .post(`/notifications/${'0'.repeat(24)}/read`)
        .expect(401);
    });
  });

  it('ao apagar o registro, apaga os avisos dele para todos, e só os dele', async () => {
    const carla = await createUser(app, { role: 'caregiver' });
    await link(carla);
    const kept = await create('blood-pressure', HIGH);
    const removed = await create('glucose', { value: 60, fasting: true });

    await request(app.getHttpServer())
      .delete(`/patients/${ana.user.id}/records/${removed}`)
      .set('Authorization', `Bearer ${ana.token}`)
      .expect(204);

    expect(await recordsSeenBy(ana)).toEqual([kept]);
    expect(await recordsSeenBy(carla)).toEqual([kept]);
  });

  it('apaga o registro mesmo se a limpeza dos avisos falhar', async () => {
    const report = vi.spyOn(app.get(ErrorReporter), 'report');
    const error = new Error('falha');
    vi.spyOn(app.get(NotificationsService), 'removeByRecord').mockRejectedValueOnce(error);
    const path = `/patients/${ana.user.id}/records/${await create('blood-pressure', HIGH)}`;
    const server = request(app.getHttpServer());

    await server.delete(path).set('Authorization', `Bearer ${ana.token}`).expect(204);

    await server.get(path).set('Authorization', `Bearer ${ana.token}`).expect(404);
    expect(report).toHaveBeenCalledExactlyOnceWith(error);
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

    it('filtra lidos e não lidos, e o total acompanha', async () => {
      const read = await create('blood-pressure', HIGH);
      await markAsRead((await latest(ana)).id).expect(200);
      const unread = await create('blood-pressure', HIGH);

      for (const [status, recordId] of [
        ['read', read],
        ['unread', unread],
      ]) {
        const { body } = await list({ status }).expect(200);
        expect(body.total).toBe(1);
        expect(body.notifications).toMatchObject([{ recordId }]);
      }
      expect(await recordsSeenBy(ana)).toEqual([unread, read]);
    });

    it('exige token', () => request(app.getHttpServer()).get('/notifications').expect(401));

    it.each([
      ['page', { page: 0 }],
      ['page', { page: 'abc' }],
      ['limit', { limit: 101 }],
      ['limit', { limit: [1, 2] }],
      ['status', { status: 'lido' }],
      ['status', { status: ['read', 'unread'] }],
    ])('recusa %s inválido: %j', async (path, query) => {
      const res = await list(query).expect(400);
      expect(res.body.error.details[0].path).toBe(path);
    });
  });
});
