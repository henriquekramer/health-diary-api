import { Injectable } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { PinoLogger } from 'nestjs-pino';
import { toSafeError } from './safe-error.js';

/** O único caminho para relatar um erro interno, para nenhum sair sem passar pela limpeza. */
@Injectable()
export class ErrorReporter {
  constructor(private readonly logger: PinoLogger) {}

  /** Grava no log e envia ao Sentry. Sem a SENTRY_DSN, o envio não faz nada. */
  report(error: unknown): void {
    const safeError = toSafeError(error);

    this.logger.error(safeError);
    Sentry.captureException(safeError, { tags: { requestId: this.requestId() } });
  }

  /** O `PinoLogger` guarda os dados da requisição em andamento. Fora de uma, não há id. */
  private requestId(): string | undefined {
    const { req } = this.logger.logger.bindings() as { req?: { id: string } };
    return req?.id;
  }
}
