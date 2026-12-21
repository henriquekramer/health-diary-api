# CLAUDE.md

Projeto de estudo de NestJS e MongoDB. Leia [docs/DESIGN.md](docs/DESIGN.md) para domínio, regras e fases. O plano de cada fase fica em `docs/specs/`.

## Modo de trabalho

O autor está aprendendo Nest e já conhece Express. Escreva o código em passos pequenos, explique em português os pontos importantes e pare ao fim de cada tarefa para dúvidas.

## Convenções

- Node 24, NestJS 12, projeto ESM: imports relativos terminam em `.js` (`import { AppModule } from './app.module.js'`), mesmo com o arquivo sendo `.ts`.
- Código e rotas em inglês; mensagens de erro e documentação em português.
- Variáveis de ambiente só pelo `ConfigService`; nunca `process.env` direto. Nova variável: atualizar `.env.example`.
- Testes unitários ao lado do código (`*.spec.ts`); e2e em `test/` (`*.e2e-spec.ts`).
- Documentação do Nest para consulta: https://docs.nestjs.com/llms.txt

## Antes de concluir uma tarefa

```sh
npm run build && npm run typecheck && npm run lint && npm run format:check && npm test && npm run test:e2e
```

## Fluxo

Uma fase por branch (`feat/…`, `chore/…`), PR para `main`. Plano da fase, aprovação, testes, implementação.
