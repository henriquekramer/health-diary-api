# Fase 1 — Fundação

**Objetivo:** a API conectada ao MongoDB, com validação automática das requisições, um formato único de erro, documentação no Swagger e CI. Nenhuma rota de negócio ainda.

**Desenho:** [docs/DESIGN.md](../DESIGN.md). **Branch:** `feat/foundation`.

**Abordagem:** validação e erros são registrados no `AppModule` com `APP_PIPE` e `APP_FILTER`. Assim valem para toda rota futura e também nos testes e2e, sem configuração repetida.

## Regras gerais

- As da fase 0, mais: erros sempre em `{ error: { code, message, details } }`, com `details` só quando houver.
- `message` em português. As mensagens de cada campo em `details` são as do class-validator, em inglês, como já era no `medical-appointments-api` com o Zod.
- Testes e2e usam o Mongo real, no banco `health-diary-test`.

## Arquivos

```
src/env.ts                        + MONGO_URL
src/app.module.ts                 + conexão, pipe e filter globais
src/main.ts                       + Swagger e encerramento limpo
src/docs.ts                       configuração do Swagger
src/errors/error-response.ts      traduz qualquer exceção para status e corpo
src/errors/error.filter.ts        filter global
src/errors/validation.ts          pipe global e formato de details
test/create-test-app.ts           monta a app para os testes e2e
test/assert-test-database.ts      recusa banco que não seja de teste
.github/workflows/ci.yml
```

---

## Tarefa 1: conexão com o MongoDB

**Produz:** `MONGO_URL` em `Env`; `assertTestDatabase(url: string): void`; `createTestApp(controllers?: Type[]): Promise<INestApplication<App>>`.

- [x] Instalar `@nestjs/mongoose` e `mongoose`.
- [x] Testes em `src/env.spec.ts`. `MONGO_URL` é obrigatória, então os testes atuais passam a informá-la:

```ts
it.each([
  undefined,
  'localhost:27017/app',
  'postgres://localhost/app',
  'mongodb://localhost:27017', // sem o nome do banco, o Mongo usaria "test" em silêncio
])('recusa MONGO_URL=%j', (MONGO_URL) => {
  expect(envSchema.safeParse({ MONGO_URL }).success).toBe(false);
});

it.each(['mongodb://localhost:27017/app', 'mongodb+srv://u:p@cluster.example.net/app'])(
  'aceita MONGO_URL=%j',
  (MONGO_URL) => {
    expect(envSchema.safeParse({ MONGO_URL }).success).toBe(true);
  },
);
```

- [x] Teste em `test/assert-test-database.spec.ts`: `mongodb://localhost:27017/health-diary-test` passa; `mongodb://localhost:27017/health-diary` lança erro.
- [x] Teste e2e em `test/app.e2e-spec.ts`: a conexão obtida com `getConnectionToken()` tem `readyState` 1 e `name` igual a `health-diary-test`.
- [x] Rodar e ver falhar.
- [x] Implementar `MongooseModule.forRootAsync` lendo a URL do `ConfigService`, com `serverSelectionTimeoutMS: 5000`, `retryAttempts: 3` e `retryDelay: 1000`. No padrão do driver, a API fica 30 segundos sem mostrar nada quando o banco está fora do ar.
- [x] `vitest.config.e2e.ts`: `env` com `NODE_ENV` e `MONGO_URL` de teste; `fileParallelism: false`, porque os arquivos dividem o mesmo banco.
- [x] `main.ts`: `app.enableShutdownHooks()`, para fechar a conexão ao encerrar.
- [x] `.env.example`: `MONGO_URL=mongodb://localhost:27017/health-diary`.
- [x] Verificar: testes passam; com o Mongo fora do ar, a API registra o erro de conexão em poucos segundos e termina com código 1.
- [x] Commit: `feat: conexão com o MongoDB`.

## Tarefa 2: formato único de erro

**Produz:** `toErrorResponse(exception: unknown): { status: number; body: ErrorBody }`; `ErrorFilter`; `type ErrorDetail = { path: string; message: string }`.

| Situação | Status | `code` | `message` |
| --- | --- | --- | --- |
| Exceção do Nest com mensagem nossa | o dela | pelo status | a informada |
| `BadRequestException()` | 400 | `BAD_REQUEST` | Requisição inválida. |
| `UnauthorizedException()` | 401 | `UNAUTHORIZED` | Não autenticado. |
| `ForbiddenException()` | 403 | `FORBIDDEN` | Acesso negado. |
| `NotFoundException()` | 404 | `NOT_FOUND` | Recurso não encontrado. |
| Rota inexistente | 404 | `NOT_FOUND` | Rota não encontrada. |
| `ConflictException()` | 409 | `CONFLICT` | Conflito com o estado atual do recurso. |
| Chave duplicada no Mongo (código 11000) | 409 | `CONFLICT` | Registro já existe. |
| JSON malformado | 400 | `INVALID_JSON` | Corpo da requisição não é um JSON válido. |
| Corpo grande demais | 413 | `PAYLOAD_TOO_LARGE` | Corpo da requisição é grande demais. |
| Qualquer outro erro | 500 | `INTERNAL_ERROR` | Erro interno do servidor. |

Uma exceção criada com `{ code, message, details }` mantém os três campos. Sem mensagem própria, o corpo da exceção do Nest não traz o campo `error`; é assim que se sabe quando usar o texto padrão.

- [x] Testes unitários em `src/errors/error-response.spec.ts`, um caso por linha da tabela, mais:

```ts
it('não vaza a mensagem de um erro inesperado', () => {
  const { status, body } = toErrorResponse(new Error('senha do banco'));
  expect(status).toBe(500);
  expect(JSON.stringify(body)).not.toContain('senha do banco');
});
```

- [x] Testes e2e: `GET /nao-existe` e um `POST` com o corpo `{"a":` respondem no formato novo.
- [x] Rodar e ver falhar.
- [x] Implementar `toErrorResponse` e o `ErrorFilter`, registrado com `APP_FILTER`. O filter grava no log só os erros 500, com a causa completa.
- [x] Commit: `feat: formato único de erro`.

## Tarefa 3: validação global

**Consome:** `ErrorDetail` e o formato da tarefa 2.
**Produz:** `createValidationPipe(): ValidationPipe`; `toDetails(errors: ValidationError[]): ErrorDetail[]`.

- [x] Instalar `class-validator` e `class-transformer`.
- [x] Testes em `test/validation.e2e-spec.ts`, com um controller que só existe no teste e um DTO com `email` (`@IsEmail`) e `kid` (objeto aninhado com `n`, `@IsInt`):

```ts
it('responde 400 com o caminho de cada campo inválido', async () => {
  const res = await request(server).post('/probe').send({ email: 'x', kid: { n: 'a' } }).expect(400);
  expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message: 'Dados inválidos.' });
  expect(res.body.error.details.map((d) => d.path)).toEqual(['email', 'kid.n']);
});

it('descarta campos que o DTO não declara', async () => {
  const res = await request(server)
    .post('/probe')
    .send({ email: 'a@b.co', kid: { n: 1 }, role: 'admin' })
    .expect(201);
  expect(res.body).toEqual({ email: 'a@b.co', kid: { n: 1 } });
});
```

- [x] Um terceiro teste: `POST` sem corpo responde 400 com `VALIDATION_ERROR`.
- [x] Rodar e ver falhar.
- [x] Implementar com `whitelist: true` e `transform: true`, registrado com `APP_PIPE`. `toDetails` percorre os filhos e junta o caminho com ponto; um campo com várias regras quebradas gera um item por regra.
- [x] Commit: `feat: validação global`.

## Tarefa 4: Swagger

**Produz:** `setupDocs(app: INestApplication): void` em `src/docs.ts`.

- [ ] Instalar `@nestjs/swagger`.
- [ ] Testes em `test/docs.e2e-spec.ts`: `GET /docs` responde 200 em HTML; `GET /docs-json` responde 200, com `info.title` igual a `Health Diary API` e a rota `/health` em `paths`.
- [ ] Rodar e ver falhar.
- [ ] Implementar com `DocumentBuilder` e `SwaggerModule.setup('docs', …)`; chamar em `main.ts` e no teste.
- [ ] Ligar o plugin `@nestjs/swagger` no `nest-cli.json`, para os DTOs aparecerem na documentação sem um decorator por campo.
- [ ] Commit: `feat: documentação no Swagger`.

## Tarefa 5: CI e README

- [ ] `.github/workflows/ci.yml`, em PR e em push na `main`: Node do `.nvmrc`, `mongo:8` como serviço com healthcheck, `npm ci` e as seis verificações do `CLAUDE.md`.
- [ ] README: `MONGO_URL`, `/docs`, formato de erro, testes e2e precisando do Mongo; sai a frase de que a API não se conecta ao banco.
- [ ] Rodar as seis verificações localmente.
- [ ] Commit: `chore: CI e README`. Push, PR e CI verde.

---

## Pontos de atenção

1. URL do Mongo sem nome do banco gravaria tudo no banco `test`; a API recusa subir (tarefa 1).
2. Mongo fora do ar: erro visível em segundos, sem ficar travada em silêncio (tarefa 1).
3. Testes apontados para o banco errado são recusados (tarefa 1).
4. Erro inesperado não expõe detalhes internos na resposta (tarefa 2).
5. Campos extras no corpo, como `role`, não chegam ao código (tarefa 3).

## Pronto quando

- `npm run start:dev` conecta ao Mongo e `http://localhost:3000/docs` abre.
- Qualquer erro responde no mesmo formato.
- O CI passa no PR.
