# Fase 2 — Contas

**Objetivo:** paciente e cuidador criam conta, entram com e-mail e senha e veem ou editam o próprio perfil. A partir daqui, toda rota exige login, a menos que seja marcada como pública.

**Desenho:** [docs/DESIGN.md](../DESIGN.md). **Branch:** `feat/accounts`.

**Abordagem:** `UsersModule` é dono da coleção `users` e exporta o `UsersService`. O `AuthModule` o importa e cuida de senha, token e do guard. O guard é global, com `APP_GUARD`: esquecer de proteger uma rota deixa de ser possível.

## Rotas

| Método | Rota | Acesso | Corpo | Sucesso |
| --- | --- | --- | --- | --- |
| POST | `/auth/register` | pública | `{ name, email, password, role, timezone? }` | 201, usuário |
| POST | `/auth/login` | pública | `{ email, password }` | 200, `{ token, user }` |
| GET | `/users/me` | logado | — | 200, usuário |
| PATCH | `/users/me` | logado | `{ name?, timezone?, targets? }` | 200, usuário |

Usuário = `{ id, name, email, role, timezone, targets, createdAt }`. Para cuidador, `targets` não aparece.

## Regras

**Campos**

| Campo | Regra |
| --- | --- |
| `name` | 1 a 100 caracteres, sem espaços nas pontas |
| `email` | válido; guardado sem espaços nas pontas e em minúsculas |
| `password` | mínimo de 8 caracteres e máximo de 72 bytes, porque o bcrypt ignora o restante |
| `role` | `patient` ou `caregiver`; não muda depois |
| `timezone` | fuso IANA, gravado com o nome oficial, porque o MongoDB diferencia maiúsculas; padrão `America/Sao_Paulo` |

**Metas** (`targets`), embutidas no usuário e criadas com os valores padrão no cadastro de paciente:

| Campo | Significado | Padrão | Faixa aceita |
| --- | --- | --- | --- |
| `highSystolic` | sistólica alta a partir de | 140 | 110 a 250 |
| `highDiastolic` | diastólica alta a partir de | 90 | 50 a 109 |
| `lowGlucose` | glicemia baixa abaixo de | 70 | 40 a 99 |
| `highFastingGlucose` | glicemia alta em jejum acima de | 130 | 100 a 300 |
| `highGlucose` | glicemia alta fora do jejum acima de | 180 | 100 a 400 |

As faixas não se cruzam, então nenhuma combinação aceita é contraditória.

**Senha:** só o hash bcrypt é gravado, com custo 10 (4 nos testes). O campo `passwordHash` tem `select: false`: não vem nas consultas, a não ser quando pedido. A resposta é montada campo a campo, nunca devolvendo o documento do banco.

**Cadastro repetido:** 409 `CONFLICT`, "E-mail já cadastrado.". Quem garante é o índice único do banco; uma consulta prévia deixaria passar dois cadastros simultâneos.

**Login:** e-mail inexistente e senha errada respondem igual: 401 `INVALID_CREDENTIALS`, "E-mail ou senha inválidos.". O bcrypt roda nos dois casos, para o tempo de resposta não revelar quem tem conta.

**Token:** JWT HS256 com `{ sub, role }`, válido por 1 dia. O papel pode ir no token porque nunca muda. `JWT_SECRET` é obrigatória, com pelo menos 32 caracteres.

**Edição:** só muda o que foi enviado, inclusive dentro de `targets`. `null` em qualquer campo responde 400. Corpo sem nenhum campo conhecido responde 400, "Informe ao menos um campo para atualizar.". Cuidador que envia `targets` recebe 403, "Só pacientes têm metas.".

## Arquivos

```
src/users/user.schema.ts            User, Targets, UserDocument, Role
src/users/users.service.ts          acesso à coleção
src/users/users.controller.ts       /users/me
src/users/dto/user.dto.ts           resposta e toUserDto
src/users/dto/update-user.dto.ts
src/users/users.module.ts
src/auth/auth.service.ts            cadastro, login, hash e token
src/auth/auth.controller.ts
src/auth/dto/register.dto.ts
src/auth/dto/login.dto.ts           LoginDto e LoginResponseDto
src/auth/jwt-auth.guard.ts
src/auth/public.decorator.ts        @Public()
src/auth/current-user.decorator.ts  @CurrentUser() e AuthUser
src/auth/auth.module.ts
src/lib/transforms.ts               limpeza de texto usada nos DTOs
test/reset-database.ts              espera os índices e esvazia as coleções
test/create-user.ts                 cadastra e devolve { token, user }
```

---

## Tarefa 1: cadastro

**Produz:**
- `UsersService.create(data: NewUser): Promise<UserDocument>`, com `NewUser = { name; email; passwordHash; role; timezone }`
- `toUserDto(user: UserDocument): UserDto`
- `AuthService.register(dto: RegisterDto): Promise<UserDto>`
- `resetDatabase(app: INestApplication): Promise<void>`

- [x] Instalar `bcrypt` e `@types/bcrypt`.
- [x] Testes em `test/auth.e2e-spec.ts`:
  1. cadastro de paciente responde 201 com as cinco metas padrão, fuso padrão e sem `password` nem `passwordHash` no corpo;
  2. no banco, `passwordHash` confere com a senha pelo bcrypt e é diferente dela;
  3. cadastro de cuidador responde sem `targets`;
  4. `" ANA@Example.com "` é guardado como `ana@example.com`, e um segundo cadastro com `ana@example.com` responde 409 com a mensagem definida;
  5. dois cadastros simultâneos com o mesmo e-mail: um 201 e um 409;
  6. corpo inválido responde 400, com `details` para `name`, `email`, `password`, `role` e `timezone`; senha de 40 letras `é` (80 bytes) é recusada; `email` como objeto (`{ "$gt": "" }`) é recusado.
- [x] Rodar e ver falhar.
- [x] Implementar o schema, os dois módulos e a rota. O service captura a chave duplicada com `isDuplicateKey`, que passa a ser exportada de `src/errors/error-response.ts`.
- [x] Commit: `feat: cadastro`.

## Tarefa 2: login

**Consome:** `UsersService`, `toUserDto`.
**Produz:** `UsersService.findByEmailWithPassword(email: string): Promise<UserDocument | null>`; `AuthService.login(dto: LoginDto): Promise<LoginResponseDto>`; `JWT_SECRET` em `Env`.

- [x] Instalar `@nestjs/jwt`.
- [x] Testes: `JWT_SECRET` ausente ou com 31 caracteres é recusada em `src/env.spec.ts`. Em `test/auth.e2e-spec.ts`, login correto responde 200 com `user` e um token cujo conteúdo tem `sub`, `role` e validade de 1 dia; e-mail em maiúsculas também entra; senha errada e e-mail inexistente respondem 401 com corpos idênticos.
- [x] Rodar e ver falhar.
- [x] Implementar com `JwtModule.registerAsync`, aceitando só HS256 na verificação.
- [x] `JWT_SECRET` em `.env.example`, com o comando `openssl rand -hex 32`, e em `vitest.config.e2e.ts`, com um valor só de teste.
- [x] Commit: `feat: login com JWT`.

## Tarefa 3: guard global e `GET /users/me`

**Produz:** `JwtAuthGuard`; `@Public()`; `@CurrentUser()`, que devolve `AuthUser = { id: string; role: Role }`; `UsersService.getById(id: string): Promise<UserDocument>`; `createUser(app, overrides?): Promise<{ token: string; user: UserDto }>`.

- [x] Testes em `test/users.e2e-spec.ts`:
  1. com token válido, responde 200 com o próprio usuário;
  2. respondem 401 `UNAUTHORIZED`: sem cabeçalho, `Bearer abc`, esquema `Basic`, token assinado com outro segredo e token expirado;
  3. token válido de usuário que não existe mais responde 401;
  4. `/health` e `/docs` continuam abertos, e rota inexistente continua 404.
- [x] Teste unitário do guard em `src/auth/jwt-auth.guard.spec.ts`: rota com `@Public()` passa sem token.
- [x] Rodar e ver falhar.
- [x] Implementar e marcar com `@Public()` as rotas de `auth`, o `/health` e os controllers de teste da fase 1.
- [x] Swagger: `addBearerAuth()`, exigência de token por padrão e rotas públicas sem cadeado.
- [x] Commit: `feat: autenticação e perfil`.

## Tarefa 4: `PATCH /users/me`

**Consome:** tudo da tarefa 3.
**Produz:** `UsersService.updateProfile(user: AuthUser, dto: UpdateUserDto): Promise<UserDocument>`.

- [x] Testes em `test/users.e2e-spec.ts`:
  1. mudar só `name` não altera fuso nem metas;
  2. mudar só `targets.highSystolic` mantém as outras quatro metas;
  3. respondem 400: `{}`, `{ "foo": 1 }`, `{ "targets": {} }`, `{ "targets": [] }`, `{ "name": null }`, `{ "targets": { "lowGlucose": 100 } }`;
  4. cuidador com `targets` recebe 403;
  5. `email`, `role` e `password` no corpo são ignorados quando há outro campo válido.
- [x] Rodar e ver falhar.
- [x] Implementar com `PartialType(…, { skipNullProperties: false })`, porque o padrão deixaria `null` passar. Metas vão para o `$set` como `targets.<campo>`; gravar o objeto inteiro apagaria as demais.
- [x] README: rotas e `JWT_SECRET`. Rodar as seis verificações.
- [x] Commit: `feat: edição de perfil`. Push, PR e CI verde.

---

## Pontos de atenção

1. O documento recém-criado traz o `passwordHash`, mesmo com `select: false`; por isso a resposta é montada campo a campo (tarefa 1).
2. Dois cadastros ao mesmo tempo com o mesmo e-mail (tarefa 1).
3. Objeto no lugar de texto no e-mail, tentativa comum de burlar consultas no Mongo (tarefa 1).
4. Rota nova sem proteção: o guard global fecha por padrão (tarefa 3).
5. Editar uma meta e perder as outras (tarefa 4).

## Fora desta fase

Limite de tentativas de login, que o desenho não prevê. O `medical-appointments-api` tem; vale decidir antes do deploy, na fase 7.

## Pronto quando

- No Swagger, dá para cadastrar, entrar, colar o token em **Authorize** e editar o perfil.
- Nenhuma resposta contém a senha ou o hash.
- O CI passa no PR.
