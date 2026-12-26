import { Injectable } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { PinoLogger } from 'nestjs-pino';

/** Relata um erro interno nos dois lugares: no log e no Sentry. */
@Injectable()
export class ErrorReporter {
  constructor(private readonly logger: PinoLogger) {}

  /** Sem a SENTRY_DSN, o envio ao Sentry não faz nada. */
  report(error: unknown): void {
    this.logger.error(error);
    Sentry.captureException(error, { tags: { requestId: this.requestId() } });
  }

  /** O `PinoLogger` guarda os dados da requisição em andamento. Fora de uma, não há id. */
  private requestId(): string | undefined {
    const { req } = this.logger.logger.bindings() as { req?: { id: string } };
    return req?.id;
  }
}
