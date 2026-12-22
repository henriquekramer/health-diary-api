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
  MONGO_URL: z
    .url({ protocol: /^mongodb(\+srv)?$/ })
    .refine(hasDatabaseName, 'Informe o nome do banco no fim da URL.'),
  // Assina os tokens: quem a conhece consegue se passar por qualquer usuário.
  JWT_SECRET: z.string().min(32),
});

export type Env = z.infer<typeof envSchema>;
