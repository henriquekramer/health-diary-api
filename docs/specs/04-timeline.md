# Fase 4 — Linha do tempo

**Objetivo:** o paciente lista os próprios registros, do mais recente ao mais antigo, com filtro por tipo e por período, em páginas.

**Desenho:** [docs/DESIGN.md](../DESIGN.md). **Branch:** `feat/timeline`.

**Abordagem:** uma rota no `RecordsController` que já existe, com os filtros validados por um DTO. O MongoDB calcula onde começa cada dia no fuso do paciente; os relatórios da fase 6 usarão a mesma conta.

## Rota

`GET /patients/:patientId/records`, para o próprio paciente. Responde 200 com `{ records, page, limit, total }`. Cada item de `records` tem o mesmo formato de `GET …/records/:id`, e `total` conta todos os registros que passam pelos filtros, não só os da página.

| Parâmetro | Regra | Padrão |
| --- | --- | --- |
| `type` | um dos cinco tipos | todos |
| `from` | dia `AAAA-MM-DD`, incluso | sem limite |
| `to` | dia `AAAA-MM-DD`, incluso; igual ou depois de `from` | sem limite |
| `page` | inteiro de 1 a 10000 | 1 |
| `limit` | inteiro de 1 a 100 | 20 |

## Regras

**Ordem:** `occurredAt` decrescente e, no empate, `_id` decrescente. Sem o desempate, registros do mesmo instante poderiam se repetir ou sumir entre páginas.

**Dias:** `from` e `to` são dias no fuso gravado no perfil do paciente, não no de quem consulta. `from=2026-01-10&to=2026-01-10` traz o dia 10 inteiro: do início do dia 10, incluso, ao início do dia 11, excluído. Mudar o fuso no perfil muda o resultado na hora, porque os registros são guardados em UTC.

**Quem calcula o início do dia:** o MongoDB, com `$dateFromString` dentro de `$expr`. O JavaScript do Node 24 não tem uma função pronta para isso, e a conta à mão erra quando o relógio pula a meia-noite, como em São Paulo em 04/11/2018.

**Dias aceitos:** datas que existem no calendário, de 1900 a 2099. Dia no futuro é aceito e só não traz registros.

**Parâmetro inválido:** responde 400 com `details`: vazio, repetido (`page=1&page=2`) ou fora da faixa. Parâmetro desconhecido é ignorado. Página além da última responde 200 com `records: []` e o `total` certo.

**Índice:** passa de `(patientId, occurredAt)` para `(patientId, occurredAt, _id)`. Com o atual, o banco lê e ordena todos os registros do paciente para devolver uma página; com o novo, num teste com 2000 registros, leu só os 20 da página.

## Arquivos

```
src/lib/days.ts                      nextDay e startOfDay
src/lib/validators.ts                + @IsDay() e @IsSameDayOrAfter()
src/records/dto/list-records.dto.ts  ListRecordsQueryDto e RecordPageDto
src/records/records.service.ts       + list
src/records/records.controller.ts    + GET
src/records/records.module.ts        importa o UsersModule, para ler o fuso
src/records/record.schema.ts         índice novo
```

---

## Tarefa 1: listar em páginas, com filtro por tipo

**Produz:**
- `ListRecordsQueryDto` com `type?`, `page` e `limit`; `RecordPageDto`
- `RecordsService.list(patientId: string, query: ListRecordsQueryDto): Promise<{ records: RecordDocument[]; total: number }>`

- [x] Testes em `test/timeline.e2e-spec.ts`:
  1. sem registros, responde `{ records: [], page: 1, limit: 20, total: 0 }`;
  2. registros dos cinco tipos, criados fora de ordem, vêm do mais recente ao mais antigo, com o mesmo corpo da criação;
  3. `limit=2` divide cinco registros em páginas de 2, 2 e 1, sempre com `total: 5`; a página 4 vem vazia com `total: 5`;
  4. cinco registros no mesmo instante, em páginas de 2, aparecem uma vez cada;
  5. `type=glucose` traz só glicemias, e `total` conta só elas;
  6. registros de outro paciente não aparecem nem entram no `total`;
  7. respondem 400: `page=0`, `page=1.5`, `page=abc`, `page=`, `page=10001`, `limit=0`, `limit=101`, `type=mood`, `page=1&page=2` e `type=glucose&type=weight`;
  8. `patientId` alheio e conta de cuidador respondem 404; sem token, 401.
- [x] Trocar, em `test/records.e2e-spec.ts`, o índice esperado. Em `test/docs.e2e-spec.ts`, conferir que a rota mostra os cinco formatos dentro de `records`.
- [x] Rodar e ver falhar.
- [x] Implementar. Query string é sempre texto: `@Type(() => Number)` converte `page` e `limit` antes da validação. A página e a contagem são duas consultas em paralelo, com o mesmo filtro.
- [x] Atualizar o índice em `docs/DESIGN.md`.
- [x] Commit: `feat: linha do tempo com paginação`.

## Tarefa 2: filtro por período no fuso do paciente

**Consome:** `RecordsService.list`; `UsersService.getById`, que traz o fuso.
**Produz:**
- `nextDay(day: string): string`; `startOfDay(day: string, timezone: string)`, que devolve a expressão do MongoDB
- `IsDay(): PropertyDecorator`; `IsSameDayOrAfter(property: string): PropertyDecorator`
- `from?` e `to?` em `ListRecordsQueryDto`

- [x] Testes unitários: `nextDay` vira mês, ano e 29 de fevereiro. `@IsDay()` aceita `2026-01-10` e `2024-02-29`, e recusa `2026-02-30`, `2026-1-1`, `20260110`, `2026-W10-1`, `1899-12-31`, `2100-01-01`, data com hora e vazio.
- [x] Testes em `test/timeline.e2e-spec.ts`:
  1. paciente em São Paulo com registros em `02:59:59Z` e `03:00:00Z` do dia 10 e do dia 11: `from` e `to` no dia 10 trazem só o segundo e o terceiro;
  2. os mesmos instantes, com o paciente em `Asia/Tokyo`, dão outro resultado; mudar o fuso no perfil muda a resposta;
  3. só `from` e só `to` funcionam sozinhos;
  4. em São Paulo, um registro em `2018-11-04T02:30:00Z` pertence ao dia 3, porque a meia-noite do dia 4 não existiu;
  5. período combinado com `type` e com `page`, com o `total` certo;
  6. `to` antes de `from` responde 400 no campo `to`; `from=2026-02-30`, `from=` e `from` repetido respondem 400.
- [x] Rodar e ver falhar.
- [x] Implementar. O fuso só é consultado quando há `from` ou `to`.
- [x] README: a rota e os parâmetros. Rodar as seis verificações.
- [x] Commit: `feat: filtro por período`. Push, PR e CI verde.

---

## Pontos de atenção

1. Registro perto da meia-noite no dia errado, por usar UTC em vez do fuso do paciente (tarefa 2).
2. Registros do mesmo instante repetidos ou perdidos entre páginas (tarefa 1).
3. `total` contando registros que a lista não mostra (tarefas 1 e 2).
4. Lista sem o filtro de `patientId`, que exporia registros de todos (tarefa 1).

## Fora desta fase

- Leitura pelo cuidador: fase 5. O fuso continua sendo o do paciente.
- Paginação por cursor: melhor para listas enormes ou que mudam enquanto são lidas, mas não permite pular para uma página nem é preciso no volume de um diário.
- O MongoDB não apaga o índice antigo quando o schema muda. Em um banco local já criado, ele fica sobrando sem atrapalhar; em produção não há nada a migrar, porque o deploy é na fase 7.

## Pronto quando

- No Swagger, dá para listar com cada filtro e trocar de página.
- O mesmo período traz registros diferentes quando o paciente muda de fuso.
- O CI passa no PR.
