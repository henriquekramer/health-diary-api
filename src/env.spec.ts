import { envSchema } from './env.js';

describe('envSchema', () => {
  it('usa os padrões quando nada é informado', () => {
    expect(envSchema.parse({})).toEqual({ NODE_ENV: 'development', PORT: 3000 });
  });

  it('converte PORT para número', () => {
    expect(envSchema.parse({ PORT: '8080' }).PORT).toBe(8080);
  });

  it.each(['abc', '', '0', '65536', '3000.5'])('recusa PORT=%j', (PORT) => {
    expect(envSchema.safeParse({ PORT }).success).toBe(false);
  });

  it('recusa NODE_ENV desconhecido', () => {
    expect(envSchema.safeParse({ NODE_ENV: 'prod' }).success).toBe(false);
  });
});
