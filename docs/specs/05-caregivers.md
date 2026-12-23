# Fase 5 — Cuidador

**Objetivo:** o paciente convida um cuidador por e-mail. Quem aceita passa a ler os registros do paciente, sem poder criar nem apagar, até o paciente revogar.

**Desenho:** [docs/DESIGN.md](../DESIGN.md). **Branch:** `feat/care-links`.

**Abordagem:** um módulo novo, `CareLinksModule`, é dono da coleção `care_links` e responde se um cuidador tem acesso a um paciente. O `PatientAccessGuard` sai de `src/records` e passa a usar essa resposta. Uma marcação na rota diz se ela aceita cuidador; sem a marcação, só o paciente entra.

## Rotas

| Método | Rota | Quem | Sucesso |
| --- | --- | --- | --- |
| POST | `/care-links` | paciente | 201, vínculo |
| GET | `/care-links` | logado | 200, lista de vínculos |
| POST | `/care-links/:id/accept` | cuidador convidado | 200, vínculo |
| POST | `/care-links/:id/decline` | cuidador convidado | 200, vínculo |
| POST | `/care-links/:id/revoke` | paciente dono | 200, vínculo |

O corpo do convite é `{ email }`. Vínculo = `{ id, caregiverEmail, status, createdAt }`. Para o cuidador, vem também `patient`: `{ id, name }` e, só enquanto o vínculo está aceito, `timezone` e `targets`.

## Regras

**Convite:** o e-mail é guardado sem espaços e em minúsculas, como no cadastro, porque é por ele que o cuidador encontra o convite. A resposta é a mesma, exista a conta ou não. O convite a um e-mail sem conta aparece quando a pessoa se cadastra como cuidadora.

**Estados:**

| De | Ação | Para | Quem |
| --- | --- | --- | --- |
| `pending` | aceitar | `accepted` | cuidador |
| `pending` | recusar | `declined` | cuidador |
| `pending` ou `accepted` | revogar | `revoked` | paciente |

Qualquer outra transição responde 409: "O convite não está mais pendente." ao aceitar ou recusar, e "O vínculo já foi encerrado." ao revogar. A mudança confere o estado e grava numa operação só, para que um aceite nunca desfaça uma revogação simultânea.

**Um vínculo ativo por par:** convidar de novo um e-mail com vínculo `pending` ou `accepted` responde 409, "Já existe um convite ativo para este e-mail.". Quem garante é um índice único parcial, que só olha esses dois estados. Depois de recusado ou revogado, dá para convidar outra vez.

**Papel errado:** cuidador que convida ou revoga e paciente que aceita ou recusa recebem 403, "Acesso negado.".

**Vínculo de outra pessoa:** inexistente ou alheio respondem o mesmo 404, "Convite não encontrado.". Id malformado responde 400.

**Listagem:** o paciente vê os que enviou; o cuidador, os que recebeu. Em todos os estados, do mais recente ao mais antigo, sem páginas, porque são poucos.

**Acesso aos registros:** o guard decide nesta ordem.

| Quem chama | Rota de leitura | Rota de escrita |
| --- | --- | --- |
| o próprio paciente | entra | entra |
| cuidador com vínculo `accepted` | entra | 403, "Cuidadores só podem ler os registros." |
| qualquer outro | 404, "Paciente não encontrado." | 404, "Paciente não encontrado." |

O vínculo é consultado a cada requisição. Por isso a revogação vale na requisição seguinte, mesmo com o token do cuidador ainda válido.

## Arquivos

```
src/care-links/care-link.schema.ts        CareLink, estados e índices
src/care-links/care-links.service.ts      convites, mudanças de estado e hasAccess
src/care-links/care-links.controller.ts
src/care-links/dto/create-care-link.dto.ts
src/care-links/dto/care-link.dto.ts       resposta e toCareLinkDto
src/care-links/patient-access.guard.ts    vem de src/records
src/care-links/caregiver-can-read.decorator.ts  @CaregiverCanRead()
src/care-links/care-links.module.ts       exporta o CareLinksService
src/auth/roles.decorator.ts               @Roles() e RolesGuard
src/lib/id-params.dto.ts                  valida o :id da rota
```

`@Roles('patient')` já liga o guard que o lê. Assim não dá para marcar uma rota e esquecer de protegê-la.

---

## Tarefa 1: convidar e listar

**Consome:** `UsersService.getById`, para saber o e-mail do cuidador logado.
**Produz:**
- `CareLink`, `CareLinkDocument`, `CareLinkStatus`
- `Roles(role: Role): MethodDecorator`
- `CareLinksService.invite(patientId: string, email: string): Promise<CareLinkDocument>`
- `CareLinksService.listFor(user: AuthUser): Promise<CareLinkDocument[]>`
- `toCareLinkDto(link: CareLinkDocument): CareLinkDto`

- [x] Testes em `test/care-links.e2e-spec.ts`:
  1. convite responde 201 com `pending`, e-mail em minúsculas e sem `patient`; a resposta tem os mesmos campos para e-mail com e sem conta;
  2. e-mail inválido, ausente ou como objeto responde 400;
  3. convite repetido responde 409, também com o e-mail em maiúsculas; de três convites simultâneos, só um é criado;
  4. dois pacientes podem convidar o mesmo cuidador, e um paciente, vários cuidadores;
  5. cuidador que convida recebe 403; sem token, 401;
  6. o paciente lista só os que enviou, do mais recente ao mais antigo;
  7. o cuidador lista só os que recebeu, com `id` e nome do paciente, sem fuso, metas, e-mail nem hash;
  8. convite feito antes do cadastro aparece para quem se cadastra depois com aquele e-mail;
  9. paciente cujo e-mail foi convidado não vê o convite na lista.
- [x] Rodar e ver falhar.
- [x] Implementar. O paciente vem junto com o vínculo pelo `populate` do Mongoose, que faz uma consulta só para a lista toda.
- [x] Commit: `feat: convite de cuidador`.

## Tarefa 2: aceitar, recusar e revogar

**Consome:** `Roles`, `toCareLinkDto`.
**Produz:** `CareLinksService.answer(user: AuthUser, id: string, status: 'accepted' | 'declined'): Promise<CareLinkDocument>`; `CareLinksService.revoke(patientId: string, id: string): Promise<CareLinkDocument>`; `IdParamsDto`.

- [x] Testes em `test/care-links.e2e-spec.ts`:
  1. aceitar responde 200 com `accepted` e passa a mostrar fuso e metas do paciente; recusar responde `declined`, sem eles;
  2. o paciente revoga um convite pendente e um vínculo aceito; depois, o cuidador deixa de ver fuso e metas;
  3. cada transição inválida da tabela responde 409 com a mensagem definida;
  4. outro cuidador que tenta aceitar, e outro paciente que tenta revogar, recebem 404, e o estado não muda;
  5. papel errado recebe 403; id malformado, 400; id inexistente, 404;
  6. depois de recusar ou revogar, um novo convite é aceito pela API;
  7. aceitar e revogar ao mesmo tempo sempre termina em `revoked`.
- [x] Rodar e ver falhar.
- [x] Implementar com `findOneAndUpdate`, filtrando pelo estado de origem.
- [x] Commit: `feat: aceitar, recusar e revogar vínculo`.

## Tarefa 3: leitura pelo cuidador

**Consome:** `CareLinksService`, `PatientAccessGuard`.
**Produz:** `CareLinksService.hasAccess(patientId: string, caregiverId: string): Promise<boolean>`; `CaregiverCanRead(): MethodDecorator`.

- [ ] Testes em `test/caregiver-access.e2e-spec.ts`:
  1. com vínculo aceito, o cuidador lista e vê os registros do paciente;
  2. com vínculo aceito, criar cada tipo e apagar respondem 403, mesmo com o corpo inválido, e nada muda no banco;
  3. sem vínculo, ou com ele pendente, recusado ou revogado, ler e escrever respondem 404;
  4. a revogação vale na requisição seguinte, com o mesmo token;
  5. aceitar o convite de um paciente não dá acesso a outro;
  6. o cuidador em outro fuso vê os dias no fuso do paciente;
  7. paciente com o id de outro paciente, id de cuidador e id malformado continuam em 404.
- [ ] Teste unitário do guard: rota sem `@CaregiverCanRead()` recusa cuidador com vínculo.
- [ ] Rodar e ver falhar.
- [ ] Implementar. As duas rotas `GET` de registros recebem `@CaregiverCanRead()`.
- [ ] README e CLAUDE.md: rotas e convenção de acesso. Rodar as seis verificações.
- [ ] Commit: `feat: leitura dos registros pelo cuidador`. Push, PR e CI verde.

---

## Pontos de atenção

1. Rota nova de escrita aberta ao cuidador por esquecimento: sem marcação, ela fica fechada (tarefa 3).
2. Aceite e revogação simultâneos deixarem acesso a quem foi revogado (tarefa 2).
3. A resposta do convite revelar se o e-mail tem conta (tarefa 1).
4. Dados do paciente, como metas, visíveis antes do aceite ou depois da revogação (tarefas 1 e 2).
5. Id malformado chegar ao banco pelo guard e virar 500 (tarefa 3).

## Fora desta fase

- Aviso ao cuidador de que há um convite: o desenho não prevê e-mail. Ele aparece ao listar.
- Cuidador encerrar o próprio acesso: o desenho dá essa ação só ao paciente.
- Impedir o paciente de convidar o próprio e-mail: o convite só fica pendente, sem efeito.

## Pronto quando

- No Swagger, dá para convidar, aceitar com outra conta, ler os registros, revogar e perder o acesso.
- Nenhuma rota de escrita aceita o cuidador.
- O CI passa no PR.
