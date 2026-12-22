import { assertTestDatabase } from './assert-test-database.js';

describe('assertTestDatabase', () => {
  it('aceita um banco de teste', () => {
    expect(() => assertTestDatabase('mongodb://localhost:27017/health-diary-test')).not.toThrow();
  });

  it.each(['mongodb://localhost:27017/health-diary', 'mongodb://test.example.net/health-diary'])(
    'recusa %s',
    (url) => {
      expect(() => assertTestDatabase(url)).toThrow(/teste/);
    },
  );
});
