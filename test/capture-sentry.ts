import * as Sentry from '@sentry/node';
import { initSentry } from '../src/observability/sentry.js';

/**
 * Liga o Sentry e guarda numa lista o que sairia, já no formato de envio. Como em produção, precisa vir
 * antes de a API ser carregada: importe o `createTestApp` depois, com `await import(…)`.
 */
export function captureSentry(): string[] {
  const sent: string[] = [];
  initSentry('https://chave@sentry.example.com/1', () =>
    Sentry.createTransport({ recordDroppedEvent: () => undefined }, async ({ body }) => {
      sent.push(typeof body === 'string' ? body : new TextDecoder().decode(body));
      return {};
    }),
  );
  return sent;
}
