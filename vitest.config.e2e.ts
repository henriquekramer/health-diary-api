import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Os arquivos dividem o mesmo banco, então rodam um de cada vez.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      MONGO_URL: 'mongodb://localhost:27017/health-diary-test',
      JWT_SECRET: 'segredo-usado-somente-nos-testes-e2e',
    },
  },
});
