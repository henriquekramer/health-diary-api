import * as Sentry from '@sentry/node';
import type { ErrorReporter } from './error-reporter.js';

/**
 * Para um erro fora de qualquer requisição, que derruba a API. Sem isto, o Node escreveria no log a mensagem
 * original, com os dados. O processo encerra de todo jeito, porque o estado dele não é mais confiável.
 */
export async function handleCrash(error: unknown, reporter: ErrorReporter): Promise<void> {
  reporter.report(error);
  // O envio acontece em segundo plano: encerrar antes o perderia.
  await Sentry.close(2000);
  process.exit(1);
}
