import type { Env } from '../env.js';

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/**
 * O seed apaga e recria dados: só roda fora de produção e num banco desta máquina. O endereço também
 * conta porque o `.env` pode apontar para o banco publicado com `NODE_ENV=development`.
 */
export function assertLocalDatabase(nodeEnv: Env['NODE_ENV'], mongoUrl: string): void {
  if (nodeEnv === 'production') throw new Error('O seed não roda em produção.');

  // Com mais de um host, o `hostname` traz todos juntos, ou a URL nem é lida: recusado nos dois casos.
  const url = URL.parse(mongoUrl);
  if (url?.protocol !== 'mongodb:' || !LOCAL_HOSTS.includes(url.hostname)) {
    // Sem mostrar a URL, que pode ter a senha do banco.
    throw new Error('O seed só roda em um banco local (localhost ou 127.0.0.1).');
  }
}
