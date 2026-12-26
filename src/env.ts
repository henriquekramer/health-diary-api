import { z } from 'zod';

/** `mongodb://host/app` sim; `mongodb://host` não: o Mongo usaria o banco "test" sem avisar. */
function hasDatabaseName(url: string): boolean {
  return (URL.parse(url)?.pathname.length ?? 0) > 1;
}

/** Variáveis de ambiente aceitas. A API não sobe se alguma for inválida. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Tudo em process.env é texto; o coerce converte "3000" para 3000.
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // Quantos proxies há entre quem chama e a API. Alto demais, deixa forjar o IP e burlar o limite de login.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  MONGO_URL: z
    .url({ protocol: /^mongodb(\+srv)?$/ })
    .refine(hasDatabaseName, 'Informe o nome do banco no fim da URL.'),
  // Assina os tokens: quem a conhece consegue se passar por qualquer usuário.
  JWT_SECRET: z.string().min(32),
  // Endereço do projeto no Sentry. Vazia ou ausente, nada é enviado. Aqui ela só é conferida: quem a usa é
  // o instrument.ts, antes de a API carregar.
  SENTRY_DSN: z.preprocess((value) => value || undefined, z.httpUrl().optional()),
});

export type Env = z.infer<typeof envSchema>;
