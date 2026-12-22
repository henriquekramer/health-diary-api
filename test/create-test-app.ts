import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupDocs } from '../src/docs.js';
import { assertTestDatabase } from './assert-test-database.js';

/** Sobe a aplicação inteira no banco de teste. `controllers` acrescenta rotas só do teste. */
export async function createTestApp(controllers: Type[] = []): Promise<INestApplication<App>> {
  assertTestDatabase(process.env.MONGO_URL ?? '');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers,
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  setupDocs(app);

  return app.init();
}
