import * as Sentry from '@sentry/node';

/**
 * Liga o envio de erros ao Sentry. Por padrão, ele envia o corpo das requisições, os cabeçalhos e as
 * consultas ao banco. Aqui sai só o erro, com o id da requisição.
 *
 * O `transport` serve para os testes verem o que sairia.
 */
export function initSentry(dsn: string, transport?: Sentry.NodeOptions['transport']): void {
  Sentry.init({
    dsn,
    transport,

    // Em vez de tirar integrações uma a uma, só entram estas. Uma nova não se liga sozinha numa atualização.
    defaultIntegrations: false,
    integrations: [
      Sentry.eventFiltersIntegration(),
      Sentry.dedupeIntegration(),
      // Mostra as linhas do nosso código em volta do erro.
      Sentry.contextLinesIntegration(),
      // Erros fora de uma requisição, que derrubam a API. O "strict" mantém o encerramento padrão do Node.
      Sentry.onUncaughtExceptionIntegration(),
      Sentry.onUnhandledRejectionIntegration({ mode: 'strict' }),
    ],

    // Segunda barreira: mesmo que uma integração entre depois, estes dados não saem.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
  });
}
