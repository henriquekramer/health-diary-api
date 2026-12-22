import { envSchema } from './env.js';

const MONGO_URL = 'mongodb://localhost:27017/app';

describe('envSchema', () => {
  it('usa os padrões quando só o obrigatório é informado', () => {
    expect(envSchema.parse({ MONGO_URL })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      MONGO_URL,
    });
  });

  it('converte PORT para número', () => {
    expect(envSchema.parse({ MONGO_URL, PORT: '8080' }).PORT).toBe(8080);
  });

  it.each(['abc', '', '0', '65536', '3000.5'])('recusa PORT=%j', (PORT) => {
    expect(envSchema.safeParse({ MONGO_URL, PORT }).success).toBe(false);
  });

  it('recusa NODE_ENV desconhecido', () => {
    expect(envSchema.safeParse({ MONGO_URL, NODE_ENV: 'prod' }).success).toBe(false);
  });

  it.each([
    undefined,
    'abc',
    'localhost:27017/app',
    'postgres://localhost/app',
    'mongodb://localhost:27017', // sem o nome do banco, o Mongo usaria "test" em silêncio
    'mongodb://localhost:27017/',
  ])('recusa MONGO_URL=%j', (MONGO_URL) => {
    expect(envSchema.safeParse({ MONGO_URL }).success).toBe(false);
  });

  it.each([MONGO_URL, 'mongodb+srv://u:p@cluster.example.net/app'])(
    'aceita MONGO_URL=%j',
    (MONGO_URL) => {
      expect(envSchema.safeParse({ MONGO_URL }).success).toBe(true);
    },
  );
});
