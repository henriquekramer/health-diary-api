import * as Sentry from '@sentry/node';

/**
 * Liga o envio de erros e de tempos ao Sentry. Por padrão, ele envia o corpo das requisições, os
 * cabeçalhos e as consultas ao banco. Aqui saem só o erro, com o id da requisição, e quanto tempo
 * levaram cada rota e cada operação no banco.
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
      // Medem os tempos. O Render chama /health o tempo todo, então ela fica de fora.
      Sentry.httpIntegration({
        ignoreIncomingRequests: (url) => url === '/health',
        breadcrumbs: false,
      }),
      Sentry.expressIntegration(),
      Sentry.mongooseIntegration(),
    ],

    // Mede todas as requisições. Com muito uso, uma fração bastaria: 0.1 mede uma em cada dez.
    tracesSampleRate: 1,
    ignoreSpans: [{ op: 'middleware' }],
    // O endereço completo traz os ids. A rota, como /patients/:patientId/records, continua.
    beforeSendSpan: (span) => {
      delete span.attributes['url.full'];
      delete span.attributes['url.path'];
      return span;
    },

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
