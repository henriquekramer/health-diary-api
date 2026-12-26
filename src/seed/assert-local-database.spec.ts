import { assertLocalDatabase } from './assert-local-database.js';

const LOCAL = 'mongodb://localhost:27017/health-diary';

describe('assertLocalDatabase', () => {
  it.each([
    LOCAL,
    'mongodb://127.0.0.1:27017/health-diary',
    'mongodb://u:p@localhost/health-diary',
  ])('aceita %s', (url) => {
    expect(() => assertLocalDatabase('development', url)).not.toThrow();
  });

  it('recusa produção, mesmo com banco local', () => {
    expect(() => assertLocalDatabase('production', LOCAL)).toThrow(/produção/);
  });

  it.each([
    'mongodb+srv://u:p@cluster.example.net/health-diary',
    'mongodb://localhost.example.com/health-diary',
    'mongodb://localhost@example.com/health-diary',
    'mongodb://localhost,example.com/health-diary',
    'mongodb://localhost:27017,example.com:27017/health-diary',
    'mongodb+srv://localhost/health-diary',
  ])('recusa %s', (url) => {
    expect(() => assertLocalDatabase('development', url)).toThrow(/local/);
  });

  it('não mostra a senha do banco no erro', () => {
    const url = 'mongodb+srv://u:segredo@cluster.example.net/health-diary';

    expect(() => assertLocalDatabase('development', url)).not.toThrow(/segredo/);
    expect(() => assertLocalDatabase('development', url)).toThrow();
  });
});
