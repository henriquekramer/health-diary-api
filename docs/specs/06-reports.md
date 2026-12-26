# Fase 6 — Relatórios

**Objetivo:** paciente e cuidador com vínculo aceito consultam três resumos dos registros: adesão aos remédios, dias fora das metas e médias por semana.

**Desenho:** [docs/DESIGN.md](../DESIGN.md). **Branch:** `feat/reports`.

**Abordagem:** um módulo novo, `ReportsModule`, só de leitura. O MongoDB agrupa e calcula com o aggregation pipeline; a API não carrega os registros para somar em JavaScript. O período e o fuso usam a mesma conta da linha do tempo.

## Rotas

Todas são `GET`, sob `/patients/:patientId/reports`, com `PatientAccessGuard` e `@CaregiverCanRead()`. Aceitam `from` e `to` e devolvem o período usado.

**`/adherence`**

```json
{ "from": "2026-01-01", "to": "2026-01-30", "taken": 27, "skipped": 3, "percentage": 90 }
```

**`/out-of-range`**: só os dias com alguma medição fora da meta, com quantas foram de cada tipo.

```json
{ "from": "…", "to": "…", "days": [{ "day": "2026-01-10", "bloodPressure": 2, "glucose": 0 }] }
```

**`/weekly-averages?type=…`**: `type` é obrigatório. Cada tipo tem o seu formato de semana:

| `type` | Item de `weeks` |
| --- | --- |
| `weight` | `{ weekStart, average, count }` |
| `blood-pressure` | `{ weekStart, systolic, diastolic, count }` |
| `glucose` | `{ weekStart, fasting, nonFasting }`, cada um `{ average, count }` ou `null` |

A resposta é `{ from, to, type, weeks }`.

## Regras

**Período:** `from` e `to` são dias no fuso do paciente, ambos inclusos, também quando quem consulta é o cuidador.

| Enviado | Período usado |
| --- | --- |
| nada | os últimos 30 dias, contando hoje |
| só `to` | os 30 dias que terminam em `to` |
| só `from` | de `from` até hoje; se `from` está no futuro, só aquele dia |
| os dois | o que foi enviado |

Mais de 366 dias responde 400 no campo `from`, "O período pode ter no máximo 366 dias.". `to` antes de `from` ou dia inválido responde 400, como na linha do tempo.

**Adesão:** `taken / (taken + skipped)`, de 0 a 100. Sem doses, `taken` e `skipped` são 0 e `percentage` é `null`.

**Fora da meta:** valem as metas atuais do paciente, para todo o período. O próprio limite conta assim:

| Medição | Fora da meta |
| --- | --- |
| Pressão baixa | sistólica **menor** que `lowSystolic`, ou diastólica **menor** que `lowDiastolic` |
| Pressão alta | sistólica **maior ou igual** a `highSystolic`, ou diastólica **maior ou igual** a `highDiastolic` |
| Glicemia baixa | **menor** que `lowGlucose` |
| Glicemia alta | **maior** que `highFastingGlucose` em jejum, ou que `highGlucose` fora do jejum |

Uma pressão com os dois valores fora da meta conta uma vez.

**Metas de pressão baixa:** `lowSystolic` (padrão 90, de 70 a 109) e `lowDiastolic` (padrão 60, de 30 a 69) entram no perfil nesta fase. Para a alta ficar sempre acima da baixa, `highDiastolic` passa a aceitar de 70 a 109. Contas que já existem usam os valores padrão.

**Semanas:** começam na segunda, no fuso do paciente. `weekStart` é essa segunda, mesmo quando cai antes de `from`; a média usa só os registros do período. Semana sem registro não aparece.

**Ordem:** dias e semanas vêm do mais antigo ao mais recente, a ordem de um gráfico.

**Arredondamento:** médias e percentual com uma casa decimal, no fim da conta.

## Arquivos

```
src/lib/days.ts                      + addDays, today, resolvePeriod e withinDays; nextDay sai
src/lib/period-query.dto.ts          PeriodQueryDto: from e to, também na linha do tempo
src/lib/round.ts                     arredonda para uma casa
src/records/records.module.ts        exporta o model de registros
src/records/records.service.ts       usa o withinDays de lib
src/reports/reports.controller.ts
src/reports/reports.service.ts       as três agregações
src/reports/dto/report-query.dto.ts  WeeklyAveragesQueryDto
src/reports/dto/report.dto.ts        formatos das respostas
src/reports/reports.module.ts
```

---

## Tarefa 1: adesão e período

**Consome:** `UsersService.getById`, para o fuso; `PatientAccessGuard`; `startOfDay`.
**Produz:**
- `Period = { from: string; to: string }`
- `addDays(day: string, days: number): string`; `today(timezone: string): string`
- `resolvePeriod(query: Partial<Period>, timezone: string): Period`, que recusa o período longo demais
- `withinDays(period: Partial<Period>, timezone: string)`, a condição do MongoDB
- `round(value: number): number`
- `ReportsService.adherence(patientId: string, query: PeriodQueryDto): Promise<AdherenceDto>`

- [x] Testes unitários: `addDays` soma e subtrai virando mês e ano; `today` às `02:30Z` é ontem em São Paulo e hoje em Tóquio; `resolvePeriod` cobre cada linha da tabela, aceita 366 dias e recusa 367; `round` leva 95.25 a 95.3.
- [x] Testes em `test/reports.e2e-spec.ts`:
  1. três doses tomadas e uma pulada dão 75; uma de três dá 33.3;
  2. sem doses, responde zeros e `percentage: null`;
  3. outros tipos de registro e doses de outro paciente não entram;
  4. sem `from` e `to`, conta uma dose de hoje e uma de 29 dias atrás, e não uma de 30 dias atrás;
  5. o período segue o fuso do paciente também quando o cuidador, em outro fuso, consulta;
  6. período longo, invertido, com dia inválido ou repetido responde 400;
  7. cuidador com vínculo aceito lê; sem vínculo, ou depois de revogado, 404; sem token, 401.
- [x] Rodar e ver falhar.
- [x] Implementar. O `aggregate` não converte o id como o `find` faz: `patientId` precisa virar `Types.ObjectId`, ou o resultado vem vazio sem erro.
- [x] Commit: `feat: relatório de adesão`.

## Tarefa 2: dias fora das metas

**Consome:** `resolvePeriod`, `withinDays`; `targets` do paciente.
**Produz:** `ReportsService.outOfRange(patientId: string, query: PeriodQueryDto): Promise<OutOfRangeDto>`

- [x] Testes em `test/reports.e2e-spec.ts`:
  1. cada limite da tabela, no valor exato e no vizinho, em jejum e fora dele;
  2. pressão com os dois valores altos conta uma vez;
  3. dois tipos no mesmo dia aparecem no mesmo item, e o tipo sem ocorrência vem com 0;
  4. dias só com medições dentro da meta não aparecem; peso, sintoma e dose não entram;
  5. mudar uma meta no perfil muda o resultado de registros antigos;
  6. registro perto da meia-noite cai no dia certo no fuso do paciente;
  7. dias do mais antigo ao mais recente; sem ocorrências, `days: []`.
- [x] Rodar e ver falhar.
- [x] Implementar. As metas entram no filtro, antes de agrupar.
- [x] Commit: `feat: relatório de dias fora das metas`.
- [x] Incluir as metas de pressão baixa no perfil e no relatório. Commit: `feat: metas de pressão baixa`.

## Tarefa 3: médias por semana

**Consome:** `resolvePeriod`, `withinDays`, `round`.
**Produz:** `ReportsService.weeklyAverages(patientId: string, query: WeeklyAveragesQueryDto): Promise<WeeklyAveragesDto>`

- [x] Testes em `test/reports.e2e-spec.ts`:
  1. média e contagem de peso e de pressão em duas semanas, com uma casa decimal;
  2. glicemia separa jejum e fora do jejum; sem medição de um deles, vem `null`;
  3. domingo às 23:59 e segunda às 00:00, no fuso do paciente, caem em semanas diferentes;
  4. a semana que cruza o ano tem um item só;
  5. `from` no meio da semana: `weekStart` é a segunda anterior, e os registros de antes de `from` não entram na média;
  6. semana sem registro não aparece; sem registros, `weeks: []`;
  7. `type` ausente, `symptom`, `dose` ou repetido responde 400.
- [x] Teste em `test/docs.e2e-spec.ts`: a rota mostra os três formatos de semana.
- [x] Rodar e ver falhar.
- [x] Implementar com `$dateTrunc`, que sabe achar a segunda-feira no fuso pedido.
- [x] README: rotas, parâmetros e módulo. Rodar as seis verificações.
- [x] Commit: `feat: relatório de médias por semana`. Push, PR e CI verde.

---

## Pontos de atenção

1. Id como texto no `aggregate`: relatório vazio, com 200 e nenhum erro (tarefa 1).
2. Agregação sem o filtro de `patientId`, que somaria registros de todos (tarefas 1 a 3).
3. Dia ou semana calculados em UTC, e não no fuso do paciente (tarefas 1 a 3).
4. Limite da meta trocado entre "maior" e "maior ou igual" (tarefa 2).
5. Média de glicemia misturando jejum e fora do jejum (tarefa 3).

## Fora desta fase

- Guardar relatórios prontos ou em cache: num teste com 18 mil registros, agrupar um ano levou milissegundos com o índice que já existe.
- Adesão por remédio: o desenho pede a soma de todos.
- Guardar o histórico das metas: as atuais valem para todo o período.

## Pronto quando

- No Swagger, os três relatórios respondem para o paciente e para o cuidador com vínculo.
- Mudar o fuso ou uma meta no perfil muda o resultado na consulta seguinte.
- O CI passa no PR.
