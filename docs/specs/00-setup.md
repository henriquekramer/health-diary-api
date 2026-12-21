# Fase 0 — Setup

**Objetivo:** projeto Nest rodando, com `GET /health`, variáveis de ambiente validadas e um MongoDB local pronto para a fase 1.

**Desenho:** [docs/DESIGN.md](../DESIGN.md). **Branch:** `chore/setup`.

**Abordagem:** partir do que `nest new` gera, tirar o que não usamos e trocar o exemplo por um módulo nosso. A conexão da API com o Mongo fica para a fase 1; aqui o banco só sobe.

**Como executar:** uma tarefa por vez, na mesma sessão, explicando cada peça antes de passar à próxima (skill `superpowers:executing-plans`).

## Regras gerais

- Node 24, NestJS 12, projeto ESM: imports relativos terminam em `.js`.
- Código e rotas em inglês; mensagens e documentação em português.
- `process.env` nunca é lido direto no código; sempre pelo `ConfigService`.
- `docs/estudos.md` continua fora do Git.

## Arquivos ao final

```
src/main.ts                       sobe o servidor
src/app.module.ts                 módulo raiz
src/env.ts                        schema das variáveis de ambiente
src/env.spec.ts
src/health/health.module.ts
src/health/health.controller.ts
src/health/health.controller.spec.ts
test/app.e2e-spec.ts              requisições HTTP contra a app inteira
docker-compose.yml                MongoDB local
.env.example  .nvmrc  .prettierignore  CLAUDE.md  README.md
```

---

## Tarefa 1: projeto gerado e enxuto

**Você vai ver:** a CLI, o que cada arquivo gerado faz, por que o Nest precisa de build.

- [ ] Gerar, a partir da pasta `Desenvolvimento` (não sobrescreve `docs/` nem `.gitignore`):

```bash
npx @nestjs/cli@12 new health-diary-api --type esm --package-manager npm --skip-git --no-observe --skip-skills --no-interactive
```

- [ ] Remover o que não usamos: `AGENTS.md`, a dependência `@nestjs/mau` e o script `deploy` (serviço pago de deploy do Nest; usaremos o Render).
- [ ] Criar `.nvmrc` com `24`; `engines.node` `>=24` no `package.json`.
- [ ] `.prettierrc` com `printWidth` 100, como no projeto anterior; `.prettierignore` com `package-lock.json`, `dist/` e `docs/`.
- [ ] Scripts: `typecheck` (`tsc --noEmit`), `format` (`prettier --write .`) e `format:check` (`prettier --check .`).
- [ ] `CLAUDE.md` curto: aponta para o desenho e as specs, lista as regras gerais acima, os comandos de verificação e a documentação do Nest para consulta (`https://docs.nestjs.com/llms.txt`).
- [ ] Verificar: `npm run build && npm run typecheck && npm run lint && npm run format:check && npm test && npm run test:e2e` passa inteiro, ainda com o "Hello World" de exemplo.
- [ ] Commit: `chore: projeto NestJS`.

## Tarefa 2: `GET /health`

**Você vai ver:** módulo, controller, decorators de rota, teste unitário e teste e2e.

**Produz:** `HealthModule`; `HealthController.check(): { status: string }`.

- [ ] Trocar o conteúdo de `test/app.e2e-spec.ts` pelos testes:

```ts
it('GET /health responde ok', () =>
  request(app.getHttpServer()).get('/health').expect(200).expect({ status: 'ok' }));

it('rota inexistente responde 404', () =>
  request(app.getHttpServer()).get('/nao-existe').expect(404));
```

- [ ] Rodar `npm run test:e2e`: o primeiro falha com 404.
- [ ] Gerar com `nest g module health` e `nest g controller health`. Implementar `check()` com `@Get()`, devolvendo `{ status: 'ok' }`.
- [ ] No `health.controller.spec.ts` gerado, afirmar `expect(controller.check()).toEqual({ status: 'ok' })`.
- [ ] Apagar `app.controller.ts`, `app.controller.spec.ts` e `app.service.ts`. O `AppModule` passa a só importar `HealthModule`.
- [ ] Verificar: `npm test` e `npm run test:e2e` passam.
- [ ] Commit: `feat: health check`.

## Tarefa 3: variáveis de ambiente validadas

**Você vai ver:** `ConfigModule` global e o `ConfigService`, a primeira injeção de dependência na prática.

**Produz:** `envSchema` (Zod) e `type Env`, em `src/env.ts`.

| Variável | Regra | Padrão |
| --- | --- | --- |
| `NODE_ENV` | `development`, `test` ou `production` | `development` |
| `PORT` | inteiro de 1 a 65535 | `3000` |

- [ ] Instalar `@nestjs/config` e `zod`.
- [ ] Escrever `src/env.spec.ts`:

```ts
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
```

- [ ] Rodar `npm test`: falha porque `./env.js` não existe.
- [ ] Implementar `src/env.ts` e registrar `ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema })` no `AppModule`.
- [ ] Em `main.ts`, ler a porta por `ConfigService<Env, true>`, com `get('PORT', { infer: true })`.
- [ ] Criar `.env.example` com as duas variáveis.
- [ ] Verificar: testes passam; depois de `npm run build`, `PORT=abc node dist/main` mostra o erro de validação e termina com código 1; `PORT=3001 node dist/main` responde em `http://localhost:3001/health`.
- [ ] Commit: `feat: variáveis de ambiente validadas`.

## Tarefa 4: MongoDB local e README

**Você vai ver:** o Mongo no Docker e uma primeira conversa com ele pelo `mongosh`.

- [ ] `docker-compose.yml` com o serviço `mongo`: imagem `mongo:8`, porta 27017 só em `127.0.0.1`, volume nomeado `mongo-data` em `/data/db` e healthcheck com `db.runCommand({ ping: 1 })` pelo `mongosh`.
- [ ] Verificar: `docker compose up -d --wait` termina sem erro. Inserir um documento pelo `mongosh`, rodar `docker compose down` e `up` de novo, e confirmar que ele continua lá. Apagar o banco de teste no fim.
- [ ] `README.md` nosso no lugar do gerado: o que é o projeto, stack, como rodar, scripts e link para o desenho.
- [ ] Verificar de novo o comando completo da tarefa 1.
- [ ] Commit: `chore: mongo local e README`. Push e PR para `main`.

---

## Pontos de atenção

O que mais provavelmente daria problema no uso, e onde está coberto:

1. `PORT` inválida ou vazia no `.env` impede a subida com mensagem clara (tarefa 3).
2. `NODE_ENV=prod`, erro comum de digitação, é recusado (tarefa 3).
3. Rota inexistente responde 404 (tarefa 2).
4. Dados do Mongo sobrevivem a `docker compose down` (tarefa 4).
5. O Mongo local não fica exposto na rede, já que roda sem senha (tarefa 4).

## Pronto quando

- `npm run start:dev` responde `{ "status": "ok" }` em `http://localhost:3000/health`.
- Build, typecheck, lint, formatação e testes passam.
- O Mongo sobe com `docker compose up -d`.
- Você consegue explicar o que são módulo, controller e `ConfigService`.
