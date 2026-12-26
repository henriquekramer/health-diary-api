import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { setupDocs } from './docs.js';

/** O que a API e os testes configuram do mesmo jeito. Chamar antes de a app subir. */
export function configureApp(app: NestExpressApplication, trustProxyHops: number): void {
  // As mensagens do próprio Nest e do `Logger` dele também saem pelo Pino.
  app.useLogger(app.get(Logger));

  // Atrás de proxies, o IP de quem chamou vem no X-Forwarded-For, que qualquer um pode forjar. O Express
  // conta estes proxies a partir do fim da lista e ignora o que veio antes. Com 0, ignora o cabeçalho.
  app.set('trust proxy', trustProxyHops);

  setupDocs(app);
}
