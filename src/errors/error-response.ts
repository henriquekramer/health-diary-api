import { HttpException, HttpStatus } from '@nestjs/common';

export type ErrorDetail = { path: string; message: string };

export type ErrorBody = {
  error: { code: string; message: string; details?: ErrorDetail[] };
};

type ErrorResponse = { status: number; body: ErrorBody };

const MONGO_DUPLICATE_KEY = 11000;

/** Textos usados quando a exceção é lançada sem mensagem própria. */
const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'Requisição inválida.',
  401: 'Não autenticado.',
  403: 'Acesso negado.',
  404: 'Recurso não encontrado.',
  409: 'Conflito com o estado atual do recurso.',
  413: 'Corpo da requisição é grande demais.',
};

/** Converte qualquer exceção no status e no corpo que a API devolve. */
export function toErrorResponse(exception: unknown): ErrorResponse {
  if (exception instanceof HttpException) return fromHttpException(exception);
  if (isDuplicateKey(exception)) return build(409, 'CONFLICT', 'Registro já existe.');

  return build(500, 'INTERNAL_ERROR', 'Erro interno do servidor.');
}

function fromHttpException(exception: HttpException): ErrorResponse {
  const status = exception.getStatus();

  if (status === 400 && exception.cause instanceof SyntaxError) {
    return build(400, 'INVALID_JSON', 'Corpo da requisição não é um JSON válido.');
  }
  if (status === 404 && /^Cannot [A-Z]+ \//.test(exception.message)) {
    return build(404, 'NOT_FOUND', 'Rota não encontrada.');
  }

  const response = exception.getResponse();
  if (isOwnError(response)) return { status, body: { error: response } };

  return build(status, HttpStatus[status] ?? 'HTTP_ERROR', messageFor(status, response));
}

function messageFor(status: number, response: string | object): string {
  // O 413 vem do leitor de corpo do Express, com texto em inglês.
  if (typeof response === 'string' && status !== 413) return response;

  // Sem mensagem própria, o Nest não preenche o campo `error` do corpo.
  if (typeof response === 'object' && 'error' in response && 'message' in response) {
    return String(response.message);
  }
  return DEFAULT_MESSAGES[status] ?? 'Não foi possível concluir a requisição.';
}

function build(status: number, code: string, message: string): ErrorResponse {
  return { status, body: { error: { code, message } } };
}

function isOwnError(response: string | object): response is ErrorBody['error'] {
  return typeof response === 'object' && 'code' in response && 'message' in response;
}

export function isDuplicateKey(exception: unknown): boolean {
  return (
    exception instanceof Error && 'code' in exception && exception.code === MONGO_DUPLICATE_KEY
  );
}
