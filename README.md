# Health Diary API

[![CI](https://github.com/henriquekramer/health-diary-api/actions/workflows/ci.yml/badge.svg)](https://github.com/henriquekramer/health-diary-api/actions/workflows/ci.yml)

API REST em que pacientes com condições crônicas registram a própria saúde no dia a dia (pressão, glicemia, peso, sintomas e doses de remédio) e compartilham os registros com quem cuida deles.

Em construção, por fases. O domínio, as regras e as fases estão em [docs/DESIGN.md](docs/DESIGN.md). Use somente dados fictícios.

**No ar:** https://health-diary-api.onrender.com

- Documentação interativa: [`/docs`](https://health-diary-api.onrender.com/docs)
- Saúde da API: [`/health`](https://health-diary-api.onrender.com/health)

> No plano grátis do Render, a API hiberna após 15 minutos sem uso. A primeira requisição depois disso pode levar cerca de um minuto.

**Stack:** Node 24 · TypeScript · NestJS 12 · MongoDB 8 · Mongoose · class-validator · Swagger · Zod (variáveis de ambiente) · Pino · Sentry · Vitest + Supertest · GitHub Actions · Render · MongoDB Atlas.

## Rodando localmente

Pré-requisitos: Node 24 e Docker.

```sh
nvm use                       # Node 24 (.nvmrc)
npm install
cp .env.example .env          # preencha a JWT_SECRET
docker compose up -d --wait   # MongoDB em localhost:27017
npm run start:dev             # http://localhost:3000/docs
```

### Variáveis de ambiente

Validadas em [src/env.ts](src/env.ts): a API não sobe com valor inválido.

| Variável           | Obrigatória | Padrão        | Descrição                                                                                                                               |
| ------------------ | ----------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `MONGO_URL`        | sim         | —             | Connection string do MongoDB, terminando com o nome do banco                                                                            |
| `JWT_SECRET`       | sim         | —             | Segredo que assina os tokens, com pelo menos 32 caracteres. Gere com `openssl rand -hex 32`                                             |
| `NODE_ENV`         | não         | `development` | `development`, `test` ou `production`                                                                                                   |
| `PORT`             | não         | `3000`        | Porta HTTP                                                                                                                              |
| `TRUST_PROXY_HOPS` | não         | `0`           | Quantos proxies há na frente da API, de 0 a 10. Define de onde vem o IP usado no limite de tentativas                                   |
| `SENTRY_DSN`       | não         | —             | Endereço do projeto no Sentry, para receber os erros internos e os tempos das rotas. Vale só como variável de ambiente, e não no `.env` |

### Scripts

| Script               | O que faz                                        |
| -------------------- | ------------------------------------------------ |
| `npm run start:dev`  | Sobe a API e recarrega a cada mudança            |
| `npm run build`      | Compila para `dist/`                             |
| `npm run start:prod` | Roda o que foi compilado                         |
| `npm run seed`       | Cria contas e registros fictícios no banco local |
| `npm test`           | Testes unitários                                 |
| `npm run test:e2e`   | Testes com requisições HTTP                      |
| `npm run typecheck`  | Verifica os tipos                                |
| `npm run lint`       | oxlint                                           |
| `npm run format`     | Formata com Prettier                             |

### Dados fictícios

`npm run seed` cria três contas, todas com a senha `senha-demo-123`:

| Conta                    | Papel     | O que tem                       |
| ------------------------ | --------- | ------------------------------- |
| `ana.demo@example.com`   | paciente  | 60 dias de registros, até ontem |
| `bruno.demo@example.com` | paciente  | Um convite pendente para Carla  |
| `carla.demo@example.com` | cuidadora | Acesso aos registros de Ana     |

Rodar de novo recria essas três e preserva as demais contas. O script se recusa a rodar em produção ou em um banco que não seja local.

### Banco local

```sh
docker compose exec mongo mongosh   # abre o terminal do MongoDB
docker compose down                 # para o banco e mantém os dados
docker compose down -v              # para o banco e APAGA os dados
```

## Testes

- `npm test`: testes unitários, sem banco.
- `npm run test:e2e`: sobem a aplicação inteira e usam o MongoDB local, no banco `health-diary-test`. Eles se recusam a rodar em um banco sem `test` no nome.

O CI roda build, tipos, lint, formatação e os dois tipos de teste a cada PR.

## Deploy

A API roda no [Render](https://render.com) e o banco no [MongoDB Atlas](https://www.mongodb.com/atlas), ambos no plano grátis. O [render.yaml](render.yaml) descreve o serviço, e cada commit na `main` é publicado depois que o CI passa.

Para publicar a sua cópia:

1. **Atlas:** crie um cluster grátis em N. Virginia (`us-east-1`) e um usuário de banco com senha gerada e o papel `readWrite` só no banco `health-diary`.
2. **Render:** em **New → Blueprint**, escolha o repositório e preencha a `MONGO_URL` com o endereço do Atlas, terminando em `/health-diary`. A `JWT_SECRET` é gerada pelo Render.
3. **Atlas:** em **Network Access**, libere só os IPs de saída do Render, listados no serviço em **Connect → Outbound**. Até lá a API não conecta, e o primeiro deploy pode falhar; depois, repita-o.
4. **Sentry (opcional):** crie um projeto e cadastre o endereço dele (DSN) no serviço do Render, em **Environment**, como `SENTRY_DSN`.

## Endpoints

As rotas com 🔒 exigem o token do login no cabeçalho `Authorization: Bearer <token>`.

| Método | Rota                                              | O que faz                                                                               |
| ------ | ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| POST   | `/auth/register`                                  | Cadastra paciente ou cuidador                                                           |
| POST   | `/auth/login`                                     | Devolve o token, válido por 1 dia                                                       |
| GET    | `/users/me` 🔒                                    | Perfil de quem está logado                                                              |
| PATCH  | `/users/me` 🔒                                    | Edita nome, fuso e metas; muda só o que for enviado                                     |
| POST   | `/care-links` 🔒                                  | Paciente convida um cuidador por e-mail                                                 |
| GET    | `/care-links` 🔒                                  | Paciente vê os convites que enviou; cuidador, os que recebeu                            |
| POST   | `/care-links/:id/accept`, `/decline` 🔒           | Cuidador aceita ou recusa um convite pendente                                           |
| POST   | `/care-links/:id/revoke` 🔒                       | Paciente cancela o convite ou encerra o acesso                                          |
| POST   | `/patients/:patientId/records/<type>` 🔒          | Cria um registro; `<type>` é `blood-pressure`, `glucose`, `weight`, `symptom` ou `dose` |
| GET    | `/patients/:patientId/records` 🔒                 | Linha do tempo, do mais recente ao mais antigo                                          |
| GET    | `/patients/:patientId/records/:id` 🔒             | Mostra um registro                                                                      |
| DELETE | `/patients/:patientId/records/:id` 🔒             | Apaga um registro                                                                       |
| GET    | `/patients/:patientId/reports/adherence` 🔒       | Doses tomadas, puladas e percentual                                                     |
| GET    | `/patients/:patientId/reports/out-of-range` 🔒    | Dias com pressão ou glicemia fora das metas                                             |
| GET    | `/patients/:patientId/reports/weekly-averages` 🔒 | Média por semana do `type` pedido: `weight`, `blood-pressure` ou `glucose`              |
| GET    | `/notifications` 🔒                               | Avisos de pressão ou glicemia fora das metas, do mais recente ao mais antigo            |
| POST   | `/notifications/:id/read` 🔒                      | Marca um aviso como lido                                                                |
| GET    | `/health`                                         | Saúde da API                                                                            |
| GET    | `/docs`                                           | Documentação interativa (Swagger)                                                       |
| GET    | `/docs-json`                                      | Documento OpenAPI                                                                       |

O paciente lê e escreve os próprios registros. O cuidador com vínculo aceito só lê, inclusive os relatórios: criar ou apagar responde 403. Para qualquer outra conta, a resposta é 404. A revogação vale já na requisição seguinte.

`occurredAt` exige o fuso, como em `2026-01-10T08:00:00-03:00`, e é devolvido em UTC.

A linha do tempo responde `{ records, page, limit, total }` e aceita, todos opcionais:

| Parâmetro       | O que faz                                                               |
| --------------- | ----------------------------------------------------------------------- |
| `type`          | Só um tipo de registro                                                  |
| `from`, `to`    | Período em dias (`AAAA-MM-DD`), inclusos, no fuso do perfil do paciente |
| `page`, `limit` | Página (padrão 1) e registros por página (padrão 20, máximo 100)        |

Os relatórios também aceitam `from` e `to`, com no máximo 366 dias. Sem eles, usam os últimos 30 dias; a resposta sempre informa o período usado. As metas são as atuais do perfil do paciente, e seus valores padrão são só ilustrativos. As semanas começam na segunda-feira.

Registrar uma pressão ou glicemia fora das metas avisa o paciente e os cuidadores com vínculo aceito. Cada pessoa tem o próprio aviso, que aponta para o registro sem mostrar o valor. Revogado o vínculo, o cuidador deixa de ver os avisos daquele paciente. A lista responde `{ notifications, page, limit, total }` e aceita `status` (`unread` ou `read`), `page` e `limit`.

Login e cadastro aceitam 10 requisições por IP a cada 15 minutos, contadas em separado. Depois disso, respondem 429, com o tempo de espera em segundos no cabeçalho `Retry-After`.

Erros seguem sempre o mesmo formato, e `details` só aparece em erros de validação:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados inválidos.",
    "details": [{ "path": "email", "message": "email must be an email" }]
  }
}
```

## Logs, erros e tempos

Cada requisição, menos o health check, gera uma linha de log com método, caminho, status, duração e, quando há login, o id do usuário. Em produção ela sai em JSON; em desenvolvimento, em texto colorido.

Toda resposta traz o cabeçalho `X-Request-Id`. Um erro interno responde 500 com mensagem genérica, e a causa vai para o log e, se configurado, para o Sentry, com o mesmo id. O corpo das requisições, os cabeçalhos e a query string não vão para nenhum dos dois. A mensagem original do erro vai.

O Sentry também recebe quanto tempo levaram cada rota e cada operação no banco. As consultas vão só com o formato, com `?` no lugar dos valores, e os caminhos, com `:patientId` no lugar do id.

Para investigar um problema:

1. Peça o `X-Request-Id` da resposta e busque por ele no log. A linha mostra a rota, o status, a duração e o usuário.
2. **A resposta foi 500?** A linha com a causa tem o mesmo id. No Sentry, busque por `requestId:<id>` para ver o erro e o trecho do código.
3. **A resposta demorou?** No Sentry, em **Explore → Traces**, procure pela rota e pelo horário: o trace separa o tempo do banco do resto.

Para achar as rotas mais lentas, use a média de `span.duration`, filtre por `is_transaction:true` e agrupe por `transaction`.

## Estrutura

```
src/
├── instrument.ts    # liga o Sentry antes de a API carregar
├── main.ts          # sobe o servidor
├── app.module.ts    # módulo raiz: configuração, banco, validação e erros globais
├── configure-app.ts # proxy e documentação, iguais na API e nos testes
├── env.ts           # variáveis de ambiente
├── docs.ts          # Swagger
├── auth/            # cadastro, login e guards de token e de papel
├── care-links/      # convites, vínculo e guard de acesso aos dados do paciente
├── errors/          # formato de erro e validação
├── health/          # health check
├── lib/             # funções de apoio
├── seed.ts, seed/   # dados fictícios para o banco local
├── notifications/   # avisos de valores fora das metas
├── observability/   # log das requisições, erros e tempos no Sentry
├── records/         # registros de saúde, uma coleção para os cinco tipos
├── reports/         # relatórios calculados pelo MongoDB
└── users/           # usuários, perfil e metas
test/                # testes e2e
```
