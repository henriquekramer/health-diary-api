import { z } from 'zod';

/** Variáveis de ambiente aceitas. A API não sobe se alguma for inválida. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Tudo em process.env é texto; o coerce converte "3000" para 3000.
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
});

export type Env = z.infer<typeof envSchema>;
