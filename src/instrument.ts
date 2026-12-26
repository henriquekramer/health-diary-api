import { initSentry } from './observability/sentry.js';

// Carregado antes da API, com `node --import`: o Sentry só mede o Express e o Mongoose se já estiver
// ligado quando eles são carregados. O ConfigService ainda não existe, então a variável é lida direto.
if (process.env.SENTRY_DSN) initSentry(process.env.SENTRY_DSN);
