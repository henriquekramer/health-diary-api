import type { LogLevel } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { envSchema, type Env } from './env.js';
import { assertLocalDatabase } from './seed/assert-local-database.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seed } from './seed/seeder.js';

const logger: LogLevel[] = ['error', 'warn'];

// Primeiro só a configuração: o AppModule já conecta ao banco, e a recusa precisa vir antes disso.
const configApp = await NestFactory.createApplicationContext(
  ConfigModule.forRoot({ validationSchema: envSchema }),
  { logger },
);
const config = configApp.get<ConfigService<Env, true>>(ConfigService);
assertLocalDatabase(
  config.get('NODE_ENV', { infer: true }),
  config.get('MONGO_URL', { infer: true }),
);

// A mesma aplicação da API, com a injeção de dependência, mas sem servidor HTTP.
const app = await NestFactory.createApplicationContext(AppModule, { logger });
try {
  await seed(app);
  const emails = Object.values(DEMO_ACCOUNTS).map(({ email }) => email);
  console.log(`Seed aplicado. Contas: ${emails.join(', ')}. Senha: ${DEMO_PASSWORD}`);
} finally {
  await app.close();
}
