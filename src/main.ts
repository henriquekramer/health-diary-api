import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import type { Env } from './env.js';

async function bootstrap() {
  // Guarda as mensagens da partida até o Pino assumir, para nenhuma sair em outro formato.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  configureApp(app, config.get('TRUST_PROXY_HOPS', { infer: true }));

  // Fecha a conexão com o banco quando o processo é encerrado.
  app.enableShutdownHooks();

  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
