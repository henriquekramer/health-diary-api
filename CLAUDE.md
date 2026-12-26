# CLAUDE.md

API REST de diário de saúde com NestJS e MongoDB. Leia [docs/DESIGN.md](docs/DESIGN.md) para domínio, regras e fases. O plano de cada fase fica em `docs/specs/`.

## Convenções

- Node 24, NestJS 12, projeto ESM: imports relativos terminam em `.js` (`import { AppModule } from './app.module.js'`), mesmo com o arquivo sendo `.ts`.
- Código e rotas em inglês; mensagens de erro e documentação em português.
- Variáveis de ambiente só pelo `ConfigService`; nunca `process.env` direto. A exceção é o `src/instrument.ts`, que liga o Sentry antes de a API carregar. Nova variável: atualizar `.env.example`.
- Toda rota exige token (guard global). Rota aberta precisa de `@Public()`; o usuário logado vem de `@CurrentUser()`.
- Respostas montadas campo a campo em um DTO (`toUserDto`); nunca devolver o documento do Mongoose.
- Erro interno só pelo `ErrorReporter`, que o leva ao log e ao Sentry. Nunca escrever dado pessoal ou medição em log ou em mensagem de erro.
- Rotas com `:patientId` usam o `PatientAccessGuard`, e toda busca filtra por `patientId` além do id. O módulo da rota importa o `CareLinksModule`.
- O cuidador só entra em rota marcada com `@CaregiverCanRead()`, que é só para leitura. Rota de um papel só: `@Roles('patient')`.
- Referência a outro documento no schema: `SchemaTypes.ObjectId`. Com `Types.ObjectId`, o id é gravado como texto.
- Testes unitários ao lado do código (`*.spec.ts`); e2e em `test/` (`*.e2e-spec.ts`), com o Mongo local rodando (`docker compose up -d --wait`).
- Documentação do Nest para consulta: https://docs.nestjs.com/llms.txt

## Antes de concluir uma tarefa

```sh
npm run build && npm run typecheck && npm run lint && npm run format:check && npm test && npm run test:e2e
```

## Fluxo

Uma fase por branch (`feat/…`, `chore/…`), PR para `main`. Plano da fase, aprovação, testes, implementação.
