# Fase 9 — Observabilidade

**Objetivo:** saber o que acontece na API publicada. Cada requisição deixa uma linha de log, e cada erro interno gera um alerta por e-mail, sem registrar o conteúdo das requisições.

**Branch:** `feat/observability`. Os lembretes passam a ser a fase 10.

**Abordagem:** o Pino escreve os logs em JSON na saída do processo, que o Render já coleta. O Sentry recebe só os erros internos. O que cada um registra é definido pelas opções deles, sem código próprio de limpeza.

## O que muda para quem usa a API

Toda resposta traz o cabeçalho `X-Request-Id`. Quem relata um problema informa esse valor, e ele leva à linha do log e ao erro no Sentry. Rotas e corpos não mudam.

## O que é registrado

Uma linha por requisição, inclusive as que dão certo:

```json
{
  "level": "info",
  "time": 1767960000000,
  "req": { "id": "f32115a5-…", "method": "GET", "path": "/notifications" },
  "userId": "6b301131…",
  "res": { "statusCode": 200 },
  "responseTime": 5,
  "msg": "GET /notifications 200 5ms"
}
```

| Situação | Nível |
| --- | --- |
| Sucesso e erros de quem chamou (2xx, 4xx) | `info` |
| Erro interno (5xx) | `error`, além de uma linha com a causa e o mesmo `req.id` |
| `GET /health` | Não registra: o Render chama a rota o tempo todo |

A mensagem resume a requisição, para a tela do Render ser lida de relance; os campos servem para a busca. O nível sai como texto, e o `pid` e o `hostname`, que o Pino inclui sozinho, ficam de fora.

As dezenas de linhas de inicialização do Nest (`Mapped {…}`) deixam de aparecer. Em desenvolvimento, o log sai colorido e legível; nos testes, não sai.

## O que não é registrado

Corpo da requisição, cabeçalhos e texto da query string, e com eles senha, token, e-mail, nome e medições. Só entram os campos escolhidos: é uma lista do que pode, e não do que não pode.

O id do usuário e os ids no caminho entram no log, porque sem eles não dá para investigar, e só dizem algo a quem tem acesso ao banco. O Sentry não os recebe, só o `requestId`.

## Decisões

- **Sentry com a coleta desligada.** A versão 11 envia por padrão o corpo das requisições. No teste feito para este plano, a pressão registrada saiu para fora. Aqui, `dataCollection` fica toda desligada e só entram as integrações necessárias.
- **Um lugar só para relatar erros:** `ErrorReporter`, usado pelo filtro de erros e pelo ouvinte dos avisos. Hoje, a falha de um aviso só aparece no log.
- **`SENTRY_DSN` opcional:** sem ela, nada é enviado. É assim em desenvolvimento e nos testes.
- **Tempos (tracing) numa segunda etapa:** a tarefa 4. O log já traz a duração de cada requisição; o Sentry mostra onde ela foi gasta.
- **O id é sempre gerado pela API.** Aceitar um enviado por quem chama permitiria forjar ou repetir ids.
- **`--enable-source-maps` na partida:** os erros apontam para a linha do `.ts`, e não do código compilado.

**Limitações aceitas:** a mensagem de um erro vai inteira para o log e o Sentry, e a de um erro do banco pode trazer o valor recusado. Os DTOs barram esses valores antes, então só um defeito no código levaria a isso; limpar cada mensagem não compensa a complexidade. O Render guarda os logs por 7 dias no plano atual. Uma falha antes de a API terminar de subir aparece só no log do Render, não no Sentry.

**Fora desta fase:** métricas e gráficos.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `src/observability/logger-options.ts` | O que o Pino registra |
| `src/observability/error-reporter.ts` | Relata o erro ao log e ao Sentry |
| `src/observability/sentry.ts` | Configuração do Sentry |
| `src/observability/observability.module.ts` | Módulo global com o `ErrorReporter` |
| `src/main.ts`, `src/app.module.ts`, `src/env.ts` | Ligam as peças e a variável nova |
| `src/errors/error.filter.ts`, `src/notifications/notifications.listener.ts` | Passam a usar o `ErrorReporter` |
| `render.yaml`, `.env.example` | `SENTRY_DSN` e source maps |

Pacotes: `nestjs-pino`, `pino-http`, `pino` e `@sentry/node`; em desenvolvimento, `pino-pretty`.

## Tarefa 1: Uma linha por requisição

**Produz:** `loggerOptions(nodeEnv: Env['NODE_ENV'])`, com as opções do Pino.

- [x] Testes em `test/logging.e2e-spec.ts`, com o log gravado em memória:
  1. sucesso, 404 e 401 geram uma linha cada, com método, caminho, status e duração, e a mensagem as resume; um 500 sai como `error`;
  2. `X-Request-Id` da resposta é o `req.id` da linha; um enviado por quem chama é ignorado;
  3. com token, a linha traz o `userId`;
  4. cadastro, login e registro de pressão não deixam senha, token, e-mail, nome nem valores no log; a query string também não aparece;
  5. `/health` não gera linha;
  6. ao subir, sai só o aviso de que a API está no ar.
- [x] Rodar e ver falhar. Implementar.
- [x] As seis verificações. Commit: `feat: log de cada requisição`.

## Tarefa 2: Causa dos erros internos

**Produz:** `ErrorReporter.report(error: unknown): void`.

- [x] Testes em `test/logging.e2e-spec.ts`:
  1. um 500 gera a linha da causa e a da requisição, com o mesmo `req.id`, e a resposta continua genérica;
  2. um 4xx não gera linha de causa.
- [x] Ajustar em `test/notifications.e2e-spec.ts` o teste de falha no aviso: o erro passa pelo `ErrorReporter`. Falha ao limpar os avisos também.
- [x] Rodar e ver falhar. Implementar.
- [x] As seis verificações.

## Tarefa 3: Sentry e publicação

**Produz:** `initSentry(dsn: string)`; `SENTRY_DSN` em `envSchema`, opcional.

- [x] Testes em `test/sentry.e2e-spec.ts`, com o envio trocado por uma lista em memória:
  1. um 500 envia um evento com `requestId`, tipo e pilha;
  2. 4xx não envia;
  3. ao registrar uma pressão que falha, o evento não traz senha, token, e-mail, nome, medições nem ids de usuário;
  4. sem `SENTRY_DSN`, nada é enviado.
- [x] Rodar e ver falhar. Implementar.
- [x] `render.yaml`, `.env.example`, README e `docs/DESIGN.md` (stack, módulos, regras e fases).
- [x] As seis verificações. Commit: `feat: erros internos no Sentry`. PR e CI verde.
- [x] **No painel, antes do merge:** criar a conta e o projeto no Sentry e cadastrar a `SENTRY_DSN` no Render.
- [ ] Depois do deploy: conferir uma linha no log do Render e o `X-Request-Id` na URL pública.

## Tarefa 4: Tempos no Sentry

**Produz:** `src/instrument.ts`, carregado com `node --import` antes da API. O Sentry só mede o Express e o Mongoose se já estiver ligado quando eles são carregados.

- [x] Testes em `test/tracing.e2e-spec.ts`, com a API carregada depois do Sentry, como em produção:
  1. um registro mede a requisição, a rota e as operações no banco, no mesmo trace;
  2. nada pessoal, nenhum id e nenhum valor de consulta sai;
  3. `/health` e os middlewares ficam de fora.
- [x] `test/sentry.e2e-spec.ts` passa a carregar na mesma ordem: o erro leva a rota, e não o caminho com o id.
- [x] Implementar. Partida nova em `render.yaml` e `start:prod`.
- [x] As seis verificações. Commit: `feat: tempos das rotas e do banco no Sentry`. PR e CI verde.
- [ ] Depois do deploy: conferir um trace no Sentry.

## Pontos de atenção

1. Conteúdo da requisição no log ou no Sentry (as três tarefas).
2. Falha no log ou no Sentry derrubando a requisição (tarefas 2 e 3).
3. Atualização do Sentry que ligue uma coleta nova: o teste 3 da tarefa 3 acusa.

## Pronto quando

- No Render, cada requisição aparece em uma linha, com status e duração.
- Um erro interno chega ao Sentry com o mesmo id que a pessoa recebeu na resposta.
- Os testes provam que o conteúdo das requisições não sai.
- O CI passa no PR.
