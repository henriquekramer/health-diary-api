# Fase 3 — Registros

**Objetivo:** o paciente cria, vê e apaga os próprios registros de pressão, glicemia, peso, sintoma e dose. A listagem fica para a fase 4.

**Desenho:** [docs/DESIGN.md](../DESIGN.md). **Branch:** `feat/records`.

**Abordagem:** uma coleção só, `records`, com discriminators do Mongoose: um schema base com os campos comuns e um schema por tipo com os campos próprios. O campo `type` diz qual deles vale para cada documento. Cada tipo tem a sua rota de criação e o seu DTO; ver e apagar são iguais para todos. Um guard decide quem acessa os registros de cada paciente.

## Rotas

| Método | Rota | Corpo, além de `occurredAt` e `notes?` | Sucesso |
| --- | --- | --- | --- |
| POST | `/patients/:patientId/records/blood-pressure` | `{ systolic, diastolic }` | 201, registro |
| POST | `/patients/:patientId/records/glucose` | `{ value, fasting }` | 201, registro |
| POST | `/patients/:patientId/records/weight` | `{ value }` | 201, registro |
| POST | `/patients/:patientId/records/symptom` | `{ description, intensity }` | 201, registro |
| POST | `/patients/:patientId/records/dose` | `{ medicationName, status }` | 201, registro |
| GET | `/patients/:patientId/records/:id` | — | 200, registro |
| DELETE | `/patients/:patientId/records/:id` | — | 204, sem corpo |

Registro = `{ id, type, occurredAt, notes?, createdAt }` mais os campos do tipo.

## Regras

**Campos**

| Campo | Regra |
| --- | --- |
| `occurredAt` | data e hora com fuso explícito, como `2026-12-22T08:00:00-03:00`; não pode estar no futuro |
| `notes` | opcional; 1 a 1000 caracteres, sem espaços nas pontas; `null` é recusado |
| `systolic` | inteiro de 50 a 300 (mmHg) |
| `diastolic` | inteiro de 20 a 200 (mmHg), menor que `systolic` |
| `value` da glicemia | inteiro de 10 a 1000 (mg/dL) |
| `fasting` | booleano obrigatório |
| `value` do peso | de 1 a 500 (kg), com até uma casa decimal |
| `description` | 1 a 500 caracteres, sem espaços nas pontas |
| `intensity` | inteiro de 1 a 10 |
| `medicationName` | 1 a 100 caracteres, sem espaços nas pontas |
| `status` | `taken` ou `skipped` |

As faixas só barram erro de digitação. Não dizem o que é saudável.

**Data:** guardada e devolvida em UTC; o fuso enviado serve para achar o instante certo e não fica gravado. O `IsISO8601` da biblioteca não basta: aceita data sem fuso e formatos que o JavaScript não entende, como `2026-W10-1T10:00:00Z`. Por isso a regra soma um formato fixo à conferência do calendário.

**Casas decimais:** o `maxDecimalPlaces` da biblioteca quebra com números como `1e-7`, e a resposta seria 500. O peso usa um validador próprio.

**Acesso:** só o próprio paciente. Qualquer outro caso responde 404 `NOT_FOUND`, "Paciente não encontrado.": id de outro paciente, id inexistente ou malformado, e conta de cuidador, até com o próprio id. O guard roda antes da validação, então quem não tem acesso recebe 404 mesmo com o corpo inválido.

**Registro:** a busca usa sempre `id` e `patientId` juntos. Registro inexistente ou de outro paciente responde 404, "Registro não encontrado.". Id de registro malformado responde 400.

**O que não vem do corpo:** `type` e `patientId` saem da rota. Se vierem no corpo, são ignorados, assim como os campos de outro tipo.

**Índice:** `(patientId, occurredAt)`, com a data em ordem decrescente. Será usado a partir da fase 4.

## Arquivos

```
src/lib/validators.ts                 @IsPastDateTime(), @IsLessThan() e @HasMaxDecimalPlaces()
src/records/record.schema.ts          schema base e os cinco tipos
src/records/records.service.ts        acesso à coleção
src/records/records.controller.ts
src/records/patient-access.guard.ts   quem acessa os registros de um paciente
src/records/dto/create-record.dto.ts  um DTO de entrada por tipo
src/records/dto/record.dto.ts         um DTO de resposta por tipo e toRecordDto
src/records/dto/record-params.dto.ts  valida o id da rota
src/records/records.module.ts
```

A classe do schema se chama `HealthRecord`, porque `Record` já é um tipo do TypeScript. A coleção é fixada como `records`.

---

## Tarefa 1: glicemia, do schema à rota

O caminho completo com um tipo só. Os outros quatro repetem o molde.

**Produz:**
- `RECORD_TYPES`, `RecordType`, `HealthRecord` e `RecordDocument`
- `PatientAccessGuard`
- `IsPastDateTime(): PropertyDecorator`
- `RecordsService.create(patientId: string, record: NewRecord): Promise<RecordDocument>`, com `NewRecord` = `{ type }` mais o DTO daquele tipo
- `toRecordDto(record: RecordDocument): RecordDto`

- [x] Testes de `@IsPastDateTime()` em `src/lib/validators.spec.ts`:
  1. aceita `2026-01-10T08:00:00-03:00`, `2026-01-10T08:00Z` e `2024-02-29T10:00:00.123Z`;
  2. recusa sem fuso, só a data, `2026-02-30T10:00:00Z`, `2026-W10-1T10:00:00Z`, `2026-01-10T08Z`, número e `null`;
  3. com o relógio fixado, aceita o instante atual e recusa um segundo depois; `09:00-03:00` é futuro quando são 11:00 UTC.
- [x] Testes em `test/records.e2e-spec.ts`:
  1. criar glicemia responde 201 com `type: "glucose"`, `occurredAt` em UTC e sem `notes` quando ele não foi enviado;
  2. no banco, o documento está em `records`, com `patientId` como `ObjectId` e `occurredAt` como data;
  3. corpo vazio responde 400, com `details` para `occurredAt`, `value` e `fasting`; `occurredAt` de amanhã, `fasting: "false"`, `notes: null` e `notes: "  "` também são recusados;
  4. `type`, `patientId` e `systolic` no corpo são ignorados;
  5. respondem o mesmo 404, com o corpo da requisição vazio: id de outro paciente, id inexistente, `abc` e cuidador com o próprio id;
  6. sem token responde 401;
  7. o índice `(patientId, occurredAt)` existe na coleção.
- [x] Rodar e ver falhar.
- [x] Implementar. O discriminator entra em `MongooseModule.forFeature` com `value: 'glucose'`; sem o `value`, o Mongoose gravaria o nome da classe em `type`. O `patientId` usa `SchemaTypes.ObjectId`; com `Types.ObjectId`, o id é gravado como texto, sem erro.
- [x] Commit: `feat: registro de glicemia`.

## Tarefa 2: pressão, peso, sintoma e dose

**Consome:** tudo da tarefa 1.
**Produz:** `IsLessThan(property: string): PropertyDecorator`; os quatro tipos em `NewRecord` e em `RecordDto`.

- [x] Testes em `test/records.e2e-spec.ts`:
  1. cada tipo responde 201 com os campos comuns e os próprios, e nada dos outros tipos;
  2. valores nos dois limites de cada faixa são aceitos, e logo fora deles respondem 400;
  3. pressão com `diastolic` igual ou maior que `systolic` responde 400 em `details`, no campo `diastolic`;
  4. peso `70.5` é aceito e `70.55`, recusado;
  5. dose com `status: "late"` e sintoma com `intensity: 5.5` são recusados.
- [x] Rodar e ver falhar.
- [x] Implementar.
- [x] Commit: `feat: registros de pressão, peso, sintoma e dose`.

## Tarefa 3: ver e apagar

**Consome:** `PatientAccessGuard`, `toRecordDto`.
**Produz:** `RecordsService.getById(patientId: string, id: string): Promise<RecordDocument>`; `RecordsService.remove(patientId: string, id: string): Promise<void>`.

- [x] Testes em `test/records.e2e-spec.ts`:
  1. ver um registro de cada tipo devolve o mesmo corpo da criação;
  2. apagar responde 204 sem corpo; depois, ver ou apagar de novo responde 404, e os outros registros continuam lá;
  3. com o próprio `patientId` e o id de um registro alheio, ver e apagar respondem 404, e o registro continua no banco;
  4. com o `patientId` alheio, ver e apagar respondem 404, "Paciente não encontrado.";
  5. id de registro malformado responde 400.
- [x] Teste em `test/docs.e2e-spec.ts`: a resposta de `GET /patients/{patientId}/records/{id}` lista os cinco formatos em `oneOf`.
- [x] Rodar e ver falhar.
- [x] Implementar.
- [x] README: rotas novas. Rodar as seis verificações.
- [x] Commit: `feat: ver e apagar registros`. Push, PR e CI verde.

---

## Pontos de atenção

1. Buscar só pelo `id` deixaria um paciente ler ou apagar o registro de outro (tarefa 3).
2. Datas que passam na validação e viram `Invalid Date` ao gravar (tarefa 1).
3. Respostas diferentes para paciente alheio e inexistente revelariam quem existe (tarefa 1).
4. `fasting` enviado como texto: `"false"` não pode virar `true` (tarefa 1).
5. Sistólica e diastólica trocadas na digitação (tarefa 2).

## Fora desta fase

- Listagem, filtros e paginação: fase 4.
- Leitura pelo cuidador: fase 5. O `PatientAccessGuard` passa a consultar o vínculo, e escrever com vínculo aceito responde 403.
- Edição: o desenho prevê apagar e criar de novo.

## Pronto quando

- No Swagger, dá para criar os cinco tipos, ver e apagar.
- Um paciente não consegue ver, criar nem apagar registros de outro.
- O CI passa no PR.
