import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { toErrorResponse } from './error-response.js';

describe('toErrorResponse', () => {
  it.each([
    [new BadRequestException(), 400, 'BAD_REQUEST', 'Requisição inválida.'],
    [new UnauthorizedException(), 401, 'UNAUTHORIZED', 'Não autenticado.'],
    [new ForbiddenException(), 403, 'FORBIDDEN', 'Acesso negado.'],
    [new NotFoundException(), 404, 'NOT_FOUND', 'Recurso não encontrado.'],
    [new ConflictException(), 409, 'CONFLICT', 'Conflito com o estado atual do recurso.'],
  ])('usa o texto padrão para %s', (exception, status, code, message) => {
    expect(toErrorResponse(exception)).toEqual({ status, body: { error: { code, message } } });
  });

  it('mantém a mensagem informada na exceção', () => {
    expect(toErrorResponse(new NotFoundException('Paciente não encontrado.'))).toEqual({
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Paciente não encontrado.' } },
    });
  });

  it('mantém a mensagem de uma HttpException genérica', () => {
    expect(toErrorResponse(new HttpException('Vínculo já aceito.', 409)).body.error).toEqual({
      code: 'CONFLICT',
      message: 'Vínculo já aceito.',
    });
  });

  it('mantém code, message e details próprios', () => {
    const error = {
      code: 'VALIDATION_ERROR',
      message: 'Dados inválidos.',
      details: [{ path: 'email', message: 'email must be an email' }],
    };

    expect(toErrorResponse(new BadRequestException(error))).toEqual({
      status: 400,
      body: { error },
    });
  });

  it('traduz rota inexistente', () => {
    const { status, body } = toErrorResponse(new NotFoundException('Cannot GET /nao-existe'));

    expect(status).toBe(404);
    expect(body.error).toEqual({ code: 'NOT_FOUND', message: 'Rota não encontrada.' });
  });

  it('traduz JSON malformado', () => {
    const cause = new SyntaxError('Unexpected end of JSON input');
    const { status, body } = toErrorResponse(new BadRequestException(cause.message, { cause }));

    expect(status).toBe(400);
    expect(body.error).toEqual({
      code: 'INVALID_JSON',
      message: 'Corpo da requisição não é um JSON válido.',
    });
  });

  it('traduz corpo grande demais', () => {
    const { status, body } = toErrorResponse(new HttpException('request entity too large', 413));

    expect(status).toBe(413);
    expect(body.error).toEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Corpo da requisição é grande demais.',
    });
  });

  it('traduz chave duplicada do Mongo', () => {
    const exception = Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
    const { status, body } = toErrorResponse(exception);

    expect(status).toBe(409);
    expect(body.error).toEqual({ code: 'CONFLICT', message: 'Registro já existe.' });
  });

  it.each([new Error('senha do banco'), 'senha do banco', null, undefined])(
    'não vaza a mensagem de um erro inesperado (%j)',
    (exception) => {
      expect(toErrorResponse(exception)).toEqual({
        status: 500,
        body: { error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' } },
      });
    },
  );
});
