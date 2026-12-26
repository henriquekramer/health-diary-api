import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import bcrypt from 'bcrypt';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { ErrorDetail } from '../src/errors/error-response.js';
import { User } from '../src/users/user.schema.js';
import { createTestApp } from './create-test-app.js';
import { resetDatabase } from './reset-database.js';

const ana = {
  name: 'Ana Souza',
  email: 'ana@example.com',
  password: 'senha-segura',
  role: 'patient',
};

describe('Contas (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(() => resetDatabase(app));

  afterAll(async () => {
    await app?.close();
  });

  function register(body: object) {
    return request(app.getHttpServer()).post('/auth/register').send(body);
  }

  describe('POST /auth/register', () => {
    it('cadastra paciente com fuso e metas padrão, sem expor a senha', async () => {
      const res = await register(ana).expect(201);

      expect(res.body).toEqual({
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        name: 'Ana Souza',
        email: 'ana@example.com',
        role: 'patient',
        timezone: 'America/Sao_Paulo',
        targets: {
          lowSystolic: 90,
          highSystolic: 140,
          lowDiastolic: 60,
          highDiastolic: 90,
          lowGlucose: 70,
          highFastingGlucose: 130,
          highGlucose: 180,
        },
        createdAt: expect.any(String),
      });
    });

    it('grava só o hash da senha', async () => {
      await register(ana).expect(201);

      const user = await app
        .get<Model<User>>(getModelToken(User.name))
        .findOne({ email: ana.email })
        .select('+passwordHash')
        .orFail();

      expect(user.passwordHash).not.toContain(ana.password);
      expect(await bcrypt.compare(ana.password, user.passwordHash)).toBe(true);
    });

    it('cadastra cuidador sem metas', async () => {
      const res = await register({ ...ana, role: 'caregiver', timezone: 'Europe/Lisbon' }).expect(
        201,
      );

      expect(res.body).toMatchObject({ role: 'caregiver', timezone: 'Europe/Lisbon' });
      expect(res.body).not.toHaveProperty('targets');
    });

    it('normaliza o e-mail e recusa repetido', async () => {
      const res = await register({ ...ana, email: ' ANA@Example.com ' }).expect(201);
      expect(res.body.email).toBe('ana@example.com');

      await register(ana)
        .expect(409)
        .expect({ error: { code: 'CONFLICT', message: 'E-mail já cadastrado.' } });
    });

    it('grava o nome oficial do fuso', async () => {
      const res = await register({ ...ana, timezone: 'america/bahia' }).expect(201);

      expect(res.body.timezone).toBe('America/Bahia');
    });

    it('aceita só um de dois cadastros simultâneos com o mesmo e-mail', async () => {
      const responses = await Promise.all([register(ana), register(ana)]);

      expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
    });

    it('aponta cada campo inválido', async () => {
      const res = await register({
        name: '   ',
        email: 'x',
        password: 'curta',
        role: 'admin',
        timezone: 'Marte/Olympus',
      }).expect(400);

      const paths = res.body.error.details.map((detail: ErrorDetail) => detail.path);
      expect(paths).toEqual(['name', 'email', 'password', 'role', 'timezone']);
    });

    it.each([
      ['senha com mais de 72 bytes', { password: 'é'.repeat(40) }],
      ['e-mail que não é texto', { email: { $gt: '' } }],
      ['fuso nulo', { timezone: null }],
    ])('recusa %s', async (_caso, change) => {
      const res = await register({ ...ana, ...change }).expect(400);

      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(() => register(ana).expect(201));

    function login(body: object) {
      return request(app.getHttpServer()).post('/auth/login').send(body);
    }

    it('devolve o usuário e um token válido por 1 dia', async () => {
      const res = await login({ email: ana.email, password: ana.password }).expect(200);

      expect(res.body.user).toMatchObject({ email: ana.email, role: 'patient' });
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2b\$/);

      const payload = app.get(JwtService).verify(res.body.token);
      expect(payload).toMatchObject({ sub: res.body.user.id, role: 'patient' });
      expect(payload.exp - payload.iat).toBe(24 * 60 * 60);
    });

    it('aceita o e-mail com maiúsculas e espaços', () =>
      login({ email: ' ANA@Example.com ', password: ana.password }).expect(200));

    it('responde igual para senha errada e e-mail inexistente', async () => {
      const wrongPassword = await login({ email: ana.email, password: 'senha-errada' }).expect(401);
      const unknownEmail = await login({ email: 'x@example.com', password: ana.password }).expect(
        401,
      );

      expect(wrongPassword.body).toEqual({
        error: { code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha inválidos.' },
      });
      expect(unknownEmail.body).toEqual(wrongPassword.body);
    });

    it.each([
      ['sem senha', { email: ana.email }],
      ['com objeto no lugar do e-mail', { email: { $gt: '' }, password: ana.password }],
      ['com objeto no lugar da senha', { email: ana.email, password: { $ne: '' } }],
    ])('recusa login %s', async (_caso, body) => {
      const res = await login(body).expect(400);

      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
