# Health Diary API

API REST em que pacientes com condições crônicas registram a própria saúde no dia a dia (pressão, glicemia, peso, sintomas e doses de remédio) e compartilham os registros com quem cuida deles.

Projeto de estudo de **NestJS** e **MongoDB**, em construção por fases. O domínio, as regras e as fases estão em [docs/DESIGN.md](docs/DESIGN.md). Use somente dados fictícios.

**Stack:** Node 24 · TypeScript · NestJS 12 · MongoDB 8 · Zod (variáveis de ambiente) · Vitest + Supertest.

## Rodando localmente

Pré-requisitos: Node 24 e Docker.

```sh
nvm use                       # Node 24 (.nvmrc)
npm install
cp .env.example .env
docker compose up -d --wait   # MongoDB em localhost:27017
npm run start:dev             # http://localhost:3000/health
```

A API ainda não se conecta ao banco; isso entra na fase 1.

### Variáveis de ambiente

Validadas em [src/env.ts](src/env.ts): a API não sobe com valor inválido.

| Variável   | Padrão        | Descrição                             |
| ---------- | ------------- | ------------------------------------- |
| `NODE_ENV` | `development` | `development`, `test` ou `production` |
| `PORT`     | `3000`        | Porta HTTP                            |

### Scripts

| Script               | O que faz                             |
| -------------------- | ------------------------------------- |
| `npm run start:dev`  | Sobe a API e recarrega a cada mudança |
| `npm run build`      | Compila para `dist/`                  |
| `npm run start:prod` | Roda o que foi compilado              |
| `npm test`           | Testes unitários                      |
| `npm run test:e2e`   | Testes com requisições HTTP           |
| `npm run typecheck`  | Verifica os tipos                     |
| `npm run lint`       | oxlint                                |
| `npm run format`     | Formata com Prettier                  |

### Banco local

```sh
docker compose exec mongo mongosh   # abre o terminal do MongoDB
docker compose down                 # para o banco e mantém os dados
docker compose down -v              # para o banco e APAGA os dados
```

## Endpoints

| Método | Rota      | O que faz    |
| ------ | --------- | ------------ |
| GET    | `/health` | Saúde da API |
