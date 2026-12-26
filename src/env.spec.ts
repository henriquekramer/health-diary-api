import { envSchema } from './env.js';

const required = {
  MONGO_URL: 'mongodb://localhost:27017/app',
  JWT_SECRET: 'x'.repeat(32),
};

function accepts(change: object): boolean {
  return envSchema.safeParse({ ...required, ...change }).success;
}

describe('envSchema', () => {
  it('usa os padrões quando só o obrigatório é informado', () => {
    expect(envSchema.parse(required)).toEqual({
      ...required,
      NODE_ENV: 'development',
      PORT: 3000,
      TRUST_PROXY_HOPS: 0,
    });
  });

  it('converte PORT para número', () => {
    expect(envSchema.parse({ ...required, PORT: '8080' }).PORT).toBe(8080);
  });

  it.each(['abc', '', '0', '65536', '3000.5'])('recusa PORT=%j', (PORT) => {
    expect(accepts({ PORT })).toBe(false);
  });

  it.each(['-1', '1.5', '11', 'true'])('recusa TRUST_PROXY_HOPS=%j', (TRUST_PROXY_HOPS) => {
    expect(accepts({ TRUST_PROXY_HOPS })).toBe(false);
  });

  it.each([undefined, ''])('aceita SENTRY_DSN=%j como desligada', (SENTRY_DSN) => {
    expect(envSchema.parse({ ...required, SENTRY_DSN }).SENTRY_DSN).toBeUndefined();
  });

  it('aceita SENTRY_DSN com um endereço', () => {
    const SENTRY_DSN = 'https://chave@o1.ingest.us.sentry.io/1';
    expect(envSchema.parse({ ...required, SENTRY_DSN }).SENTRY_DSN).toBe(SENTRY_DSN);
  });

  it.each(['abc', 'mongodb://localhost/app'])('recusa SENTRY_DSN=%j', (SENTRY_DSN) => {
    expect(accepts({ SENTRY_DSN })).toBe(false);
  });

  it('recusa NODE_ENV desconhecido', () => {
    expect(accepts({ NODE_ENV: 'prod' })).toBe(false);
  });

  it.each([
    undefined,
    'abc',
    'localhost:27017/app',
    'postgres://localhost/app',
    'mongodb://localhost:27017', // sem o nome do banco, o Mongo usaria "test" em silêncio
    'mongodb://localhost:27017/',
  ])('recusa MONGO_URL=%j', (MONGO_URL) => {
    expect(accepts({ MONGO_URL })).toBe(false);
  });

  it.each(['mongodb://localhost:27017/app', 'mongodb+srv://u:p@cluster.example.net/app'])(
    'aceita MONGO_URL=%j',
    (MONGO_URL) => {
      expect(accepts({ MONGO_URL })).toBe(true);
    },
  );

  it.each([undefined, '', 'x'.repeat(31)])('recusa JWT_SECRET=%j', (JWT_SECRET) => {
    expect(accepts({ JWT_SECRET })).toBe(false);
  });
});
