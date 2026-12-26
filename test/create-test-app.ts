import type { INestApplication, Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { getOptionsToken } from '@nestjs/throttler';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { assertTestDatabase } from './assert-test-database.js';

type Options = {
  /** Rotas que só existem no teste. */
  controllers?: Type[];
  /** Usa o limite real de login e cadastro. Sem isto não há limite: os testes criam muitas contas do mesmo IP. */
  limitAttempts?: boolean;
  trustProxyHops?: number;
};

/** Sobe a aplicação inteira no banco de teste. */
export async function createTestApp({
  controllers = [],
  limitAttempts = false,
  trustProxyHops = 0,
}: Options = {}): Promise<INestApplication<App>> {
  assertTestDatabase(process.env.MONGO_URL ?? '');

  const builder = Test.createTestingModule({ imports: [AppModule], controllers });
  if (!limitAttempts) {
    builder.overrideProvider(getOptionsToken()).useValue([{ limit: Infinity, ttl: 1000 }]);
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app, trustProxyHops);

  return app.init();
}
