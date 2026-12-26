# Fase 8 — Alertas

**Objetivo:** quando o paciente registra uma pressão ou glicemia fora das metas, ele e os cuidadores com vínculo aceito recebem um aviso dentro da API.

**Desenho:** [docs/DESIGN.md](../DESIGN.md), seção "Extras". **Branch:** `feat/alerts`.

**Abordagem:** o módulo de registros emite um evento interno e não sabe quem escuta. O módulo novo, `NotificationsModule`, escuta, confere as metas e grava os avisos. Eventos do `@nestjs/event-emitter`, dentro do mesmo processo.

## Rotas

| Rota | Quem | O que faz |
| --- | --- | --- |
| `GET /notifications` | logado | Os próprios avisos, do mais recente ao mais antigo |
| `POST /notifications/:id/read` | dono do aviso | Marca como lido e devolve o aviso |

`GET` aceita `status` (`unread` ou `read`; sem ele, todos), `page` e `limit`, com os mesmos padrões da linha do tempo, e responde `{ notifications, page, limit, total }`. Cada aviso:

```json
{
  "id": "…",
  "patient": { "id": "…", "name": "Ana Souza" },
  "recordId": "…",
  "recordType": "blood-pressure",
  "createdAt": "2026-01-10T11:00:00.000Z",
  "readAt": null
}
```

O aviso não traz o valor medido. Quem quiser vê-lo consulta o registro, e essa rota confere o acesso de novo.

## Regras

**Quando avisa:** ao criar um registro fora das metas, pela mesma regra do relatório de dias fora das metas. Valem as metas daquele momento: mudar uma meta depois não cria nem apaga avisos. Um registro com data antiga também avisa. Peso, sintoma e dose nunca avisam.

**Quem recebe:** o paciente e cada cuidador com vínculo aceito naquele momento. Quem aceita o convite depois não recebe os avisos anteriores.

**Quem vê:** cada pessoa vê só os seus. O cuidador vê os de pacientes com vínculo aceito **agora**: revogado o vínculo, eles somem da lista na requisição seguinte, e marcar como lido responde 404. Se o vínculo for refeito, os antigos voltam a aparecer.

**Lido:** é de cada pessoa. O paciente ler não marca o do cuidador. Marcar de novo mantém a data da primeira leitura.

**Registro apagado:** os avisos dele são apagados para todos.

**Falha no aviso:** não impede nem desfaz o registro, que responde 201. O erro vai para o log, e o aviso se perde.

## Dados

**`notifications`**: `userId` (quem recebe), `patientId`, `recordId`, `recordType`, `createdAt`, `readAt` (ausente até ser lido). Um documento por pessoa, porque cada uma lê no seu tempo.

Índices: `(userId, _id)`, para a lista, e `recordId`, para apagar junto com o registro.

## Decisões

- **`emitAsync` com `await`:** a resposta espera os avisos serem gravados. Custa alguns milissegundos e garante que, ao receber o 201, o aviso já está lá. Com `emit`, um encerramento da API logo após a resposta perderia o aviso.
- **Erros do ouvinte ficam no log:** é o padrão do pacote, confirmado em teste.
- **Uma regra de metas só:** `outOfTarget`, hoje dentro do serviço de relatórios, vai para um arquivo próprio e serve aos dois. O ouvinte pergunta ao banco se aquele registro atende à condição, em vez de repetir a regra em JavaScript.
- **Evento só com ids e tipo:** quem escuta busca o que precisa.
- **`$min` para marcar como lido:** grava a data só se não houver uma anterior, em uma operação.

**Limitação aceita:** se a API cair entre gravar o registro e gravar o aviso, o aviso se perde. Um produto que não pudesse perder avisos gravaria o evento no banco, junto com o registro, e o processaria depois (padrão *outbox*).

**Fora desta fase:** e-mail, push, avisos em tempo real, marcar todos como lidos e aviso de convite recebido.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `src/records/record.events.ts` | Nomes e formatos dos eventos |
| `src/records/out-of-target.ts` | A regra das metas, tirada de `reports.service.ts` |
| `src/records/records.service.ts` | Emite ao criar e ao apagar |
| `src/care-links/care-links.service.ts` | Quem são os cuidadores do paciente e os pacientes do cuidador |
| `src/lib/page-query.dto.ts` | `page` e `limit`, tirados da linha do tempo |
| `src/notifications/notification.schema.ts` | Schema e índices |
| `src/notifications/notifications.listener.ts` | Escuta os eventos |
| `src/notifications/notifications.service.ts` | Grava, lista, marca e apaga |
| `src/notifications/notifications.controller.ts`, `dto/` | As duas rotas |

---

## Tarefa 1: Evento e aviso do paciente

**Produz:**
- `RECORD_CREATED = 'record.created'` e `RecordCreatedEvent = { recordId: string; patientId: string; type: RecordType }`
- `outOfTarget(targets: Targets)`, a lista de condições do MongoDB, sem mudança
- `NotificationsService.notifyIfOutOfTarget(event: RecordCreatedEvent): Promise<void>` e `list(user: AuthUser, query)`

- [x] Testes em `test/notifications.e2e-spec.ts`:
  1. pressão alta, pressão baixa e glicemia fora da meta geram um aviso cada, já visível quando a criação responde;
  2. medição dentro da meta, peso, sintoma e dose não geram;
  3. valem as metas do momento: mudar a meta depois não altera a lista;
  4. o aviso não traz o valor medido;
  5. cada paciente vê só os seus, do mais recente ao mais antigo, com paginação;
  6. com o ouvinte falhando, criar o registro responde 201 e ele fica gravado;
  7. sem token, 401; `page` e `limit` inválidos, 400.
- [x] Rodar e ver falhar.
- [x] Implementar. Os testes de relatório continuam passando sem mudança.
- [x] O seed apaga também os avisos das contas de demonstração, porque já passa a gerá-los.
- [x] As seis verificações. Commit: `feat: aviso ao registrar valor fora da meta`.

## Tarefa 2: Avisos do cuidador

**Produz:** `CareLinksService.caregiverIdsOf(patientId: string): Promise<string[]>` e `patientIdsOf(caregiverId: string): Promise<string[]>`, os dois só com vínculos aceitos.

- [ ] Testes em `test/notifications.e2e-spec.ts`:
  1. dois cuidadores com vínculo aceito recebem, cada um o seu, com o nome do paciente;
  2. convite pendente, recusado ou revogado não recebe;
  3. quem aceita depois não vê os avisos anteriores;
  4. ao revogar, os avisos daquele paciente somem, e os de outro paciente ficam;
  5. ao refazer o vínculo, os antigos voltam.
- [ ] Rodar e ver falhar. Implementar.
- [ ] As seis verificações. Commit: `feat: aviso para os cuidadores`.

## Tarefa 3: Lido, registro apagado e seed

**Produz:** `RECORD_REMOVED = 'record.removed'`; `NotificationsService.markAsRead(user: AuthUser, id: string)` e `removeByRecord(recordId: string)`.

- [ ] Testes em `test/notifications.e2e-spec.ts`:
  1. marcar como lido preenche `readAt`; repetir mantém a primeira data;
  2. ler não afeta o aviso das outras pessoas;
  3. `status` filtra lidos e não lidos, e `total` acompanha; valor desconhecido ou repetido, 400;
  4. aviso de outra pessoa, inexistente ou de vínculo revogado, 404; id malformado, 400;
  5. apagar o registro apaga os avisos de todos, e só os dele.
- [ ] Teste em `test/seed.e2e-spec.ts`: Ana e Carla têm avisos, e rodar de novo mantém a quantidade.
- [ ] Rodar e ver falhar. Implementar.
- [ ] README e `docs/DESIGN.md`: rotas, módulo, coleção e regra.
- [ ] As seis verificações. Commit: `feat: marcar avisos como lidos`. PR e CI verde.
- [ ] Depois do merge e do deploy automático, conferir um aviso na URL pública.

## Pontos de atenção

1. Cuidador vendo avisos depois de revogado (tarefas 2 e 3).
2. Falha no aviso impedindo o registro da medição (tarefa 1).
3. Regra das metas divergindo entre aviso e relatório (tarefa 1).
4. Valor de saúde copiado para o aviso (tarefa 1).

## Pronto quando

- No Swagger, registrar uma pressão alta como Ana gera um aviso para ela e para Carla.
- Revogado o vínculo, Carla deixa de ver os avisos de Ana.
- O CI passa no PR.
