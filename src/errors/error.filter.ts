import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { toErrorResponse } from './error-response.js';

/** Todo erro lançado durante uma requisição passa por aqui. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const { status, body } = toErrorResponse(exception);

    // A resposta de um 500 é genérica; a causa fica só no log.
    if (status >= 500) this.logger.error(exception);

    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }
}
