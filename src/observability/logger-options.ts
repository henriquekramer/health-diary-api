import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Request } from 'express';
import type { Options } from 'pino-http';
import type { AuthRequest } from '../auth/current-user.decorator.js';
import type { Env } from '../env.js';

/** Partes do Nest que descrevem cada módulo e rota ao subir: dezenas de linhas que não ajudam. */
const STARTUP_CONTEXTS = ['InstanceLoader', 'RoutesResolver', 'RouterExplorer'];

/**
 * O que vai para o log. Os serializers são uma lista do que pode sair: sem eles, o Pino grava todos os
 * cabeçalhos, inclusive o token. Um campo novo aqui não pode ser dado pessoal nem de saúde.
 */
export function loggerOptions(nodeEnv: Env['NODE_ENV']): { pinoHttp: Options } {
  return {
    pinoHttp: {
      level: nodeEnv === 'test' ? 'silent' : 'info',
      // Sem o `pid` e o `hostname`, que o Pino inclui por padrão.
      base: null,
      formatters: { level: (label) => ({ level: label }) },

      // Sempre gerado aqui: um id enviado por quem chama poderia ser forjado ou repetido.
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      serializers: {
        req: ({ id, method, url }) => ({ id, method, path: withoutQuery(url) }),
        res: ({ statusCode }) => ({ statusCode }),
        // O padrão copiaria todas as propriedades do erro. O `raw` é o erro original, com o nome certo.
        err: ({ raw, type, message, stack }) => ({ type: raw?.name ?? type, message, stack }),
      },
      // O guard só preenche o usuário depois; o Pino chama de novo no fim da requisição.
      customProps: (req) => {
        const { user } = req as Partial<AuthRequest>;
        return user ? { userId: user.id } : {};
      },

      // O Render chama o health check o tempo todo.
      autoLogging: { ignore: ({ url }) => url === '/health' },
      customLogLevel: (_req, res) => (res.statusCode >= 500 ? 'error' : 'info'),
      customSuccessMessage: (req, res, ms) => summary(req, res, ms),
      // Num 500, o Pino acrescenta um erro genérico. A causa já sai em outra linha, com o mesmo id.
      customErrorMessage: (req, res, _error, ms?: number) => summary(req, res, ms),
      customErrorObject: (_req, _res, _error, { err: _err, ...line }) => line,

      hooks: {
        logMethod(args, method) {
          const [first] = args as [unknown];
          if (!isStartupDetail(first)) method.apply(this, args);
        },
      },

      // Colorido e legível no terminal. Em produção, uma linha de JSON.
      ...(nodeEnv === 'development' && {
        transport: { target: 'pino-pretty', options: { singleLine: true } },
      }),
    },
  };
}

/** "GET /notifications 200 5ms": para entender a linha de relance. */
function summary(req: IncomingMessage, res: ServerResponse, ms?: number): string {
  return `${req.method} ${withoutQuery((req as Request).originalUrl)} ${res.statusCode} ${ms}ms`;
}

function withoutQuery(url = ''): string {
  return url.split('?')[0] ?? '';
}

function isStartupDetail(first: unknown): boolean {
  return (
    typeof first === 'object' &&
    first !== null &&
    'context' in first &&
    STARTUP_CONTEXTS.includes(String(first.context))
  );
}
