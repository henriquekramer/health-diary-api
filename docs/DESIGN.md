# Desenho — Health Diary API

API REST em que pacientes com condições crônicas registram a própria saúde no dia a dia e compartilham os registros com quem cuida deles.

## Por que este projeto

É um projeto de **estudo de NestJS e MongoDB**, para quem já fez um projeto com Express e PostgreSQL (`medical-appointments-api`) e nunca usou Nest. O domínio foi escolhido porque exige o que cada tecnologia tem de próprio:

- **MongoDB:** registros de formatos diferentes numa mesma linha do tempo, decisões de embutir ou referenciar, relatórios por agregação.
- **NestJS:** módulos, injeção de dependência, guards com papéis e vínculo, pipes, filters; nos extras, eventos e tarefas agendadas.

**Deu certo se**, ao final, o autor consegue explicar o papel de cada peça do Nest e por que cada dado foi modelado daquele jeito no Mongo.

**Modo de trabalho:** Claude escreve o código em passos pequenos e explica os pontos importantes, comparando com o Express quando ajuda. Cada fase termina com o autor rodando, testando no Swagger e tirando dúvidas (na fase 0, ainda sem Swagger, pelo navegador).

## Escopo

**Núcleo:** contas, cuidador, registros e relatórios.
**Extras, no fim:** alertas e, depois, lembretes de remédio. O projeto está completo sem eles.

**Fora do escopo:** front-end, e-mail ou push de verdade, refresh token, recuperação de senha, verificação de e-mail, exclusão de conta, edição de registros (apaga e cria de novo).

**O que seria um fracasso:** virar um projeto complexo demais, com camadas e abstrações que escondem o Nest, ou código entregue sem explicação.

**Dados:** somente fictícios. Os limites de saúde usados aqui são ilustrativos e não servem como orientação médica.

## Abordagens consideradas

| Abordagem | Ganha | Perde |
| --- | --- | --- |
| **1. Módulos por funcionalidade, uma coleção única de registros** (escolhida) | Estrutura padrão do Nest; linha do tempo numa consulta só | Exige aprender discriminators cedo |
| 2. Mesmos módulos, uma coleção por tipo | Cada tipo é um CRUD simples | Linha do tempo junta várias coleções; código repetido |
| 3. Camadas (domínio, casos de uso, repositórios) | Isola a regra do framework e do banco | Muitos arquivos; confunde o que é Nest e o que é arquitetura |

A 1 foi escolhida por ser a que mais ensina as duas tecnologias sem complexidade extra.

## Stack

Node 24 · TypeScript · NestJS 12 (projeto ESM) · MongoDB 8 · Mongoose via `@nestjs/mongoose` · class-validator · `@nestjs/jwt` + bcrypt · `@nestjs/config` · `@nestjs/swagger` · Vitest + Supertest · oxlint · GitHub Actions · Render + MongoDB Atlas.

- Vitest e oxlint são os padrões do Nest 12 em projetos ESM.
- Mongo local por Docker Compose, em servidor único. Nenhuma regra deste desenho precisa de transação.
- Testes de integração usam um Mongo real, num banco cujo nome contém `test`, e se recusam a rodar em qualquer outro.
- Código e rotas em inglês; mensagens de erro e documentação em português.

## Módulos

```
src/auth         cadastro, login, guard de JWT
src/users        perfil, fuso e metas
src/care-links   convite e vínculo entre paciente e cuidador; guard de acesso
src/records      registros e linha do tempo
src/reports      relatórios por agregação
```

## Dados

**`users`**: `name`, `email` (único, minúsculo), `passwordHash`, `role` (`patient` ou `caregiver`), `timezone` (padrão `America/Sao_Paulo`), `targets` (embutido, só paciente), `createdAt`.

**`care_links`**: `patientId`, `caregiverEmail`, `caregiverId` (preenchido no aceite), `status` (`pending`, `accepted`, `declined`, `revoked`), `createdAt`. Índice único parcial impede dois vínculos ativos (`pending` ou `accepted`) entre o mesmo paciente e e-mail.

**`records`**: campos comuns `patientId`, `type`, `occurredAt`, `notes` (opcional), `createdAt`, mais os campos de cada tipo:

| `type` | Campos próprios |
| --- | --- |
| `blood-pressure` | `systolic`, `diastolic` (mmHg) |
| `glucose` | `value` (mg/dL), `fasting` |
| `weight` | `value` (kg) |
| `symptom` | `description`, `intensity` (1 a 10) |
| `dose` | `medicationName`, `status` (`taken` ou `skipped`) |

Índice em `(patientId, occurredAt)`.

**Embutir ou referenciar:** `targets` fica dentro do usuário porque é pequeno e sempre lido com ele. Registros ficam em coleção própria porque crescem sem limite.

**`targets` padrão, editáveis pelo paciente:** pressão alta a partir de 140 sistólica ou 90 diastólica; glicemia baixa abaixo de 70; glicemia alta acima de 130 em jejum ou de 180 fora do jejum.

## Rotas

| Método e rota | Quem | O que faz |
| --- | --- | --- |
| `POST /auth/register`, `POST /auth/login` | público | Cria conta com papel; devolve JWT |
| `GET /users/me`, `PATCH /users/me` | logado | Perfil; edita nome, fuso e metas |
| `POST /care-links` | paciente | Convida por e-mail |
| `GET /care-links` | logado | Paciente vê os que enviou; cuidador, os que recebeu, com `id` e nome do paciente e, após o aceite, fuso e metas |
| `POST /care-links/:id/accept`, `/decline` | cuidador convidado | Responde ao convite |
| `POST /care-links/:id/revoke` | paciente dono | Cancela convite ou encerra acesso |
| `POST /patients/:patientId/records/<type>` | o próprio paciente | Cria registro; uma rota por tipo |
| `GET /patients/:patientId/records` | paciente ou cuidador | Linha do tempo: `from`, `to`, `type`, `page`, `limit` |
| `GET /patients/:patientId/records/:id` | paciente ou cuidador | Detalhe |
| `DELETE /patients/:patientId/records/:id` | o próprio paciente | Remove |
| `GET /patients/:patientId/reports/weekly-averages` | paciente ou cuidador | Média por semana do `type` pedido: `glucose`, `blood-pressure` ou `weight` |
| `GET /patients/:patientId/reports/out-of-range` | paciente ou cuidador | Dias com pressão ou glicemia fora das metas, com a contagem de medições de cada tipo |
| `GET /patients/:patientId/reports/adherence` | paciente ou cuidador | Doses tomadas, puladas e percentual, somando todos os remédios |
| `GET /health`, `GET /docs` | público | Saúde da API; Swagger |

Os três relatórios também aceitam `from` e `to`. Uma rota de criação por tipo mantém cada DTO simples e o Swagger claro. A coleção continua única.

## Regras

1. **Acesso:** o paciente lê e escreve os próprios dados. O cuidador com vínculo `accepted` só lê; tentar escrever responde 403.
2. **Sem vínculo:** paciente inexistente e paciente alheio respondem o mesmo 404, para não revelar quem existe. O vínculo é checado antes do papel: sem vínculo aceito, 404 até para escrita. O id de uma conta de cuidador também responde 404.
3. **Papel:** escolhido no cadastro e fixo. Médico e familiar usam o papel `caregiver`.
4. **Convite:** vale também para e-mail sem conta; aparece quando a pessoa se cadastra como cuidadora. A resposta não informa se a conta existe.
5. **Estados do vínculo:** `pending → accepted | declined | revoked` e `accepted → revoked`. Transição inválida ou convite ativo repetido responde 409. A revogação vale na requisição seguinte.
6. **Datas:** `occurredAt` exige fuso explícito e não pode estar no futuro. `from` e `to` são dias (`AAAA-MM-DD`) no fuso do paciente, ambos inclusos.
7. **Relatórios:** dias e semanas seguem o fuso do paciente; a semana começa na segunda. Período padrão de 30 dias, máximo de 1 ano. As metas atuais valem para todo o período. Semanas nas pontas entram parciais, só com os registros do período. A média de glicemia separa jejum e fora do jejum, porque as metas são diferentes.
8. **Adesão:** `taken / (taken + skipped)` das doses registradas. Doses que ninguém registrou não contam. Sem doses, o percentual é `null`.
9. **Erros:** formato único `{ error: { code, message, details } }`, igual ao do projeto anterior.
10. **Senha:** só como hash; nenhuma resposta a expõe. Login com e-mail inexistente ou senha errada responde igual. Cadastro com e-mail já usado responde 409.

**Limitações aceitas**, que um produto real precisaria resolver:

- Sem verificação de e-mail, alguém poderia se cadastrar com o e-mail de um convidado.
- O 409 no cadastro revela que o e-mail já tem conta.
- Uma conta tem um papel só. Quem já é paciente precisa de outro e-mail para ser cuidador, e um convite ao e-mail de um paciente fica pendente.

## Extras

- **Alertas:** criar um registro emite um evento interno. Se o valor estiver fora das metas, o módulo `notifications` grava um aviso para o paciente e os cuidadores com vínculo aceito. O aviso aponta para o registro, sem copiar o valor. Se o vínculo for revogado, o cuidador deixa de ver os avisos daquele paciente. Rotas para listar e marcar como lido.
- **Lembretes:** o paciente cadastra remédios com horários, e uma tarefa agendada grava o aviso na hora certa, sem duplicar. No plano grátis do Render o serviço hiberna, então lembretes não disparam enquanto ele dorme.

## Fases

Uma branch e um PR por fase. Cada feature começa com uma spec curta em `docs/specs/NN-slug.md`, aprovada antes do código.

| Fase | Entrega | O que ensina |
| --- | --- | --- |
| 0. Setup | Projeto Nest, configuração validada, Docker Compose, `/health` | CLI, módulos, controller, `ConfigModule` |
| 1. Fundação | Conexão com o Mongo, validação global, formato de erro, Swagger, testes, CI | Pipes, exception filters, ciclo da requisição |
| 2. Contas | Cadastro, login, perfil e metas | Services, injeção, DTOs, schemas, guard, `@CurrentUser` |
| 3. Registros | Criar, ver e apagar os cinco tipos | Discriminators, índices |
| 4. Linha do tempo | Listagem com filtros e paginação | Consultas no Mongoose, validação de query |
| 5. Cuidador | Convites, vínculo e acesso de leitura | Guards com metadata e `Reflector`, módulos que se usam |
| 6. Relatórios | Os três relatórios | Aggregation pipeline |
| 7. Seed e deploy | Dados fictícios só em desenvolvimento (recusa rodar em produção), Render e Atlas, README | Build e produção |
| 8. Extra: alertas | Avisos de valor fora da meta | Eventos, desacoplamento |
| 9. Extra: lembretes | Remédios e avisos por horário | Tarefas agendadas |

## Fica a critério de quem implementa

Limites exatos de validação (tamanhos, faixas plausíveis), tamanho de página, nomes de arquivos, validade do token e onde um interceptor for útil.
