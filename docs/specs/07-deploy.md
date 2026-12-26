# Fase 7 — Seed e deploy

**Objetivo:** a API responde numa URL pública, com o login protegido contra tentativas em massa, e o ambiente local ganha dados fictícios com um comando.

**Desenho:** [docs/DESIGN.md](../DESIGN.md). **Branch:** `feat/deploy`.

**Abordagem:** API no Render e banco no MongoDB Atlas, os dois no plano grátis. O Render constrói a partir da `main`, só com o CI verde, seguindo o `render.yaml` do repositório. Nenhum segredo entra no Git.

## Regras

**Limite de tentativas** (`@nestjs/throttler`):

- `POST /auth/login` e `POST /auth/register`: 10 requisições por IP a cada 15 minutos, contadas separadamente em cada rota. As demais rotas ficam sem limite.
- Conta toda requisição, inclusive as que dão certo. A 11ª responde 429, `TOO_MANY_REQUESTS`, "Muitas tentativas. Tente de novo mais tarde.", com o cabeçalho `Retry-After`.
- A contagem fica na memória do processo. Zera quando a API reinicia e serve para uma instância só, que é o caso do plano grátis.

**IP de quem chama:** no Render, a requisição passa por proxies, e o IP original vem no cabeçalho `X-Forwarded-For`, que qualquer um pode forjar. A variável `TRUST_PROXY_HOPS` diz em quantos proxies confiar:

- padrão `0`: ignora o cabeçalho, o certo para rodar localmente;
- número baixo demais em produção: pessoas diferentes dividem o mesmo limite;
- número alto demais: dá para escapar do limite forjando o cabeçalho.

A documentação do Render não informa o número. Medido na API publicada, é `3`: com `1` e `2`, requisições da mesma origem caíam em contagens diferentes; com `3`, a contagem é uma só, e forjar o cabeçalho não a reinicia. Se o Render mudar o caminho, é preciso medir de novo.

**Seed** (`npm run seed`):

- Só roda com `NODE_ENV` diferente de `production` **e** banco em `localhost` ou `127.0.0.1`. A segunda condição protege quem deixou a URL do Atlas no `.env`.
- Contas: Ana (paciente), Carla (cuidadora, vínculo aceito com Ana) e Bruno (paciente, convite pendente para Carla).
- Os e-mails são `ana.demo@example.com` e parecidos, para não coincidir com contas criadas à mão.
- A recusa vem antes de conectar ao banco.
- Ana recebe 60 dias de registros dos cinco tipos, terminando ontem, com valores fixos por dia, sem sorteio. Há dias fora das metas, doses puladas e glicemia em jejum e fora dele, para os três relatórios terem o que mostrar.
- Rodar de novo recria os dados dessas três contas e não toca nas demais.

## Decisões

- **Seed pelos services:** `NestFactory.createApplicationContext` monta a aplicação sem servidor HTTP. O script usa `AuthService`, `CareLinksService` e `RecordsService`, e assim respeita as mesmas regras da API. Os models entram só para apagar.
- **`nest start --entryFile seed`:** o Node não roda os decorators do Nest direto do `.ts`, então o script passa pelo build. Ele recria a pasta `dist/`, a mesma do `start:dev`.
- **`npm ci --include=dev` no build do Render:** com `NODE_ENV=production`, o `npm ci` pula as dependências de desenvolvimento, e o comando `nest` não existe.
- **`node dist/main` direto, sem npm:** o sinal de encerramento do Render chega à API, que fecha a conexão com o banco.
- **`/health` não consulta o banco:** com o banco fora do ar, reiniciar a API não resolveria.
- **Índices criados pelo Mongoose ao subir**, como hoje. Com muitos dados, seria um passo separado do deploy.

**Fora desta fase:** CORS (nenhum site consome a API), domínio próprio, seed em produção e monitoramento.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `src/configure-app.ts` | O que `main.ts` e os testes aplicam igual: proxy e documentação |
| `src/env.ts`, `.env.example` | `TRUST_PROXY_HOPS`, inteiro de 0 a 10 |
| `src/auth/auth.module.ts`, `src/auth/auth.controller.ts` | `ThrottlerModule` e `ThrottlerGuard` |
| `src/seed.ts` | Entrada do script: confere o ambiente, roda e encerra |
| `src/seed/assert-local-database.ts` | A recusa |
| `src/seed/seeder.ts` | Contas e vínculos; apaga e recria |
| `src/seed/demo-records.ts` | Os registros de Ana |
| `render.yaml` | Configuração do Render |

---

## Tarefa 1: Limite de tentativas

- [x] Testes em `test/rate-limit.e2e-spec.ts`:
  1. a 11ª tentativa de login responde 429 no formato de erro da API, com `Retry-After`, mesmo com a senha certa;
  2. o cadastro tem contagem própria: continua respondendo com o login bloqueado;
  3. corpo inválido também conta;
  4. `/health` e `/users/me` não têm limite;
  5. com `TRUST_PROXY_HOPS=1`, IPs diferentes têm contagens separadas, e um valor forjado no começo do `X-Forwarded-For` não escapa do limite;
  6. com `0`, o cabeçalho é ignorado.
- [x] Teste em `src/env.spec.ts`: padrão 0; negativo, fracionado e texto são recusados.
- [x] `createTestApp` usa um limite alto por padrão, porque os outros testes criam muitas contas do mesmo IP.
- [x] Implementar. Documentar o 429 no Swagger das duas rotas. Regra nova no `docs/DESIGN.md`.
- [x] As seis verificações. Commit: `feat: limite de tentativas de login e cadastro`.

## Tarefa 2: Seed

- [x] Teste unitário da recusa: `production` com banco local, URL `mongodb+srv` do Atlas, host que só começa com `localhost` (`localhost.exemplo.com`) e lista com um host remoto são recusados; `localhost` e `127.0.0.1` passam.
- [x] Testes em `test/seed.e2e-spec.ts`:
  1. as três contas fazem login; Carla lê os registros de Ana e não os de Bruno;
  2. os três relatórios de Ana vêm com dados, e a adesão fica entre 0 e 100, sem ser nenhum dos dois;
  3. nenhum registro no futuro;
  4. rodar duas vezes mantém as mesmas quantidades e preserva os dados de outra conta.
- [x] Implementar. README: `npm run seed` e as contas.
- [x] Rodar o seed no banco local e conferir pelo Swagger.
- [x] As seis verificações. Commit: `feat: seed de dados fictícios`.

## Tarefa 3: Configuração do deploy

- [x] `render.yaml`: serviço web Node, plano `free`, região `virginia`, `autoDeployTrigger: checksPass`, `healthCheckPath: /health`; `NODE_ENV=production`, `TRUST_PROXY_HOPS`, `JWT_SECRET` gerado pelo Render e `MONGO_URL` pedida no painel (`sync: false`).
- [x] Testar os comandos de build e de início do `render.yaml` numa cópia limpa do projeto, com `NODE_ENV=production`.
- [x] README: seção de deploy.
- [x] As seis verificações. Commit: `chore: configuração do deploy no Render`. PR e merge.

## Tarefa 4: No ar

Contas, senhas e a `MONGO_URL` são digitadas por quem é dono delas, direto nos painéis.

- [x] Atlas: projeto e cluster grátis em N. Virginia (`us-east-1`), a mesma região do Render.
- [x] Atlas: usuário de banco só para a API, com senha gerada e o papel `readWrite` apenas no banco `health-diary`.
- [x] Render: criar o Blueprint a partir do repositório e colar a `MONGO_URL`, terminando em `/health-diary`.
- [x] Atlas: liberar só as faixas de IP de saída do Render (**Connect → Outbound**), nunca `0.0.0.0/0`. São divididas com outros clientes da região, então a senha forte continua necessária. O primeiro deploy pode falhar até essa etapa; basta repetir.
- [x] Conferir na URL pública: `/health`, `/docs`, cadastro, login, criar, listar e apagar um registro, um relatório, e 404 para outra conta.
- [x] Conferir `TRUST_PROXY_HOPS` pelo cabeçalho `X-RateLimit-Remaining`:
  1. mudar o `X-Forwarded-For` a cada requisição **não** pode reiniciar a contagem;
  2. outra rede (o celular fora do Wi-Fi) **precisa** ter contagem própria.
- [x] README: URL pública e o aviso de que a primeira requisição pode levar cerca de um minuto, porque o plano grátis hiberna após 15 minutos sem uso. Ajustar `TRUST_PROXY_HOPS` se preciso. Segundo PR: `docs: endereço da API`.

## Riscos

1. Apagar dados reais com o seed (tarefa 2, recusa por ambiente e por endereço).
2. Limite que não limita, ou que bloqueia todo mundo junto, por causa do proxy (tarefas 1 e 4).
3. Segredo no Git: o `render.yaml` só tem nomes de variáveis (tarefa 3).
4. Build que funciona aqui e falha no Render (tarefa 3, cópia limpa).

## Referências

- [Render: Blueprint](https://render.com/docs/blueprint-spec), [plano grátis](https://render.com/docs/free) e [IPs de saída](https://render.com/docs/outbound-ip-addresses)
- [Atlas: limites do cluster grátis](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) (0,5 GB, 500 conexões)
- [@nestjs/throttler](https://github.com/nestjs/throttler)
