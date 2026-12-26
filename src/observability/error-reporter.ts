import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { toSafeError } from './safe-error.js';

/** O único caminho para relatar um erro interno, para nenhum sair sem passar pela limpeza. */
@Injectable()
export class ErrorReporter {
  constructor(private readonly logger: PinoLogger) {}

  /** O `PinoLogger` junta sozinho os dados da requisição em andamento, inclusive o id. */
  report(error: unknown): void {
    this.logger.error(toSafeError(error));
  }
}
