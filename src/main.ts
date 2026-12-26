import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import type { Env } from './env.js';
import { handleCrash } from './observability/crash.js';
import { ErrorReporter } from './observability/error-reporter.js';
import { initSentry } from './observability/sentry.js';

async function bootstrap() {
  // Guarda as mensagens da partida até o Pino assumir, para nenhuma sair em outro formato.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  const sentryDsn = config.get('SENTRY_DSN', { infer: true });
  if (sentryDsn) initSentry(sentryDsn);

  // Uma promessa rejeitada sem tratamento também chega aqui: é o padrão do Node.
  process.on('uncaughtException', (error) => void handleCrash(error, app.get(ErrorReporter)));

  configureApp(app, config.get('TRUST_PROXY_HOPS', { infer: true }));

  // Fecha a conexão com o banco quando o processo é encerrado.
  app.enableShutdownHooks();

  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
