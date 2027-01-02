# AGENTS.md

Mapa do sistema para agentes de código. Leia isto antes de abrir arquivos: aqui está onde cada coisa mora, como roda e o que não pode quebrar.

**Sigo** é um sistema de vida gamificado: metas, rotina, hábitos, diário, finanças… com XP e um assistente de IA por chat e voz. Um app web Angular (`frontend/`) conversa com uma API REST em Node + Express (`backend/`), **tudo em TypeScript estrito**, com os tipos da API divididos entre os dois (`shared/api.types.ts`). Roda no computador com SQLite e na AWS com Lambda + DynamoDB. O modelo de linguagem fica **fora da AWS**: um Qwen4 no PC do dono, que a Lambda alcança pela Tailscale ([servidor do modelo](#servidor-do-modelo-llm-local)). Ouvir e falar rodam no aparelho da pessoa.

Mais fundo, só se precisar: [detalhes por assunto](docs/DETALHES.md) (marca, IA, personas, fotos, backup, idiomas) · [API](docs/API.md) (gerada) · [regras do app e da IA](docs/GUIA.md) · [voz](docs/VOZ.md) · [desenhos da nuvem](docs/ARQUITETURA.md) · [deploy e custos](docs/DEPLOY.md) · [variáveis de ambiente](README.md).

## Os 4 passos

É a ideia do dono sobre como o sistema funciona. Tela, texto ou função nova entra em um destes passos e usa estes nomes:

| Passo | O que entra | Onde fica no Sigo |
|---|---|---|
| 1. Quem eu sou | Identidade + Valores e princípios | tela Identidade, antes de Metas |
| 2. O que eu quero | Metas + Vision board | duas telas, Metas antes |
| 3. Como eu chego | Plano de ação | dentro de cada meta |
| 4. O que eu repito | Rotina + Hábitos (checklist do dia, Vícios e Egos) | duas telas |

**Falhar não pode custar caro:** um dia ruim não zera a sequência, atraso não conta contra a pessoa, e a revisão da semana pergunta como ela está e se ainda quer aquilo. Regra nova que tira algo de quem falhou precisa do sim do dono.

A pessoa vê os passos em **Mais → Como o Sigo se conecta** (`layout/prelude/`) e a IA os lê em `ai/guide.ts`. Mudou um passo: mude nos dois, aqui e no [guia](docs/GUIA.md#o-sistema-em-cadeia).

## O ecossistema

São três apps, cada um com repositório, publicação e endereço próprios, e **uma conta só, que é a do Sigo**:

| App | Repositório | O que recebe do Sigo |
|---|---|---|
| **Sigo** (este) | `sigo` | é o dono das contas e dos dados |
| **Sigo Companion** (só chat e voz) | `sigo-companion` | um token que só alcança as rotas marcadas com `apps: ['companion']` |
| **Teacher** (inglês por voz) | `teacher` | só id, nome e e-mail, sem token |

- **Extensões:** os outros dois já vêm no menu **…**, e a pessoa tira os que não quiser (`game/extensions.ts`, `layout/extensions/`). Tirar do menu não apaga nada.
- **Login:** o app manda a pessoa para `#/connect`, o Sigo confere quem é e a devolve com um código de uso único. Os passos estão em `modules/auth/app-login.service.ts`.
- **Endereços:** `FORJA_APP_COMPANION_URL` e `FORJA_APP_TEACHER_URL`. Sem endereço, o app não aparece.
- Função do Companion ou do Teacher vai no repositório dele, não aqui. Nenhum app cria um segundo cadastro de contas.

## Regras

- **Todo push na `main` publica na AWS.** Trabalhe numa branch, abra PR e só faça merge com o sim do dono.
- **O repositório é público.** Nada de chave, número de conta, e-mail ou dado pessoal em código, doc, teste ou commit. Segredos: `.env` na raiz (computador) e SSM `/forja/env/*` (nuvem).
- `backend/import/` (notas e fotos pessoais) e `backend/data/` ficam fora do git: não leia, não publique, não use em teste.
- **Custo zero na AWS:** uma tabela DynamoDB, provisionada 25/25. Nada de on-demand, tabela nova, EC2, RDS, NAT ou API Gateway HTTP.
- **"forja" é o nome interno antigo e fica** (recursos da AWS, `FORJA_*`, `forja.token`, `X-Forja-Origin`, `forja.db`): trocar desloga todos e recria recursos com dados. Para a pessoa, o nome é sempre **Sigo** (masculino).
- Textos do app, docs, comentários e commits em **português do Brasil**; código, rotas, campos JSON e códigos de erro em **inglês**.
- **Notas privadas:** a tag `privada` nunca chega à IA (`PUBLIC_NOTES` em `ai/tools.ts`). Nota no cofre (`hidden=1`) não aparece em lugar nenhum: consulta nova à tabela `notes` leva `AND hidden=0`.
- **O endereço público do servidor do modelo, o IP do PC e a senha não entram no repositório.** Ficam só no SSM e no PC.
- O eSpeak NG é GPL-3: roda só no servidor, nunca vai para o navegador.
- Ao parar um servidor de teste, mate só o PID que você subiu, nunca `node` em geral.

## Comandos

```bash
npm install && npm start          # http://localhost:3000 (Node 22.22.3+)
npm run dev                       # só o backend, reiniciando a cada mudança
npm --prefix frontend start       # só o frontend, em :4200 (com o backend em :3000)
npm run build                     # confere os tipos dos dois lados e gera frontend/dist
npm -w backend run check          # só os tipos do backend, infra e scripts
npm run test:unit                 # testes unitários do frontend e do backend
npm run docs                      # regera docs/API.md

# testar sem tocar nos dados reais (sem IA)
cd backend && PORT=3077 FORJA_DB=/tmp/teste.db FORJA_LLM_KEY= node src/server.ts
node backend/test/smoke.ts http://127.0.0.1:3077                               # API inteira
python3 frontend/test/ui.py http://localhost:3077 <pasta-de-prints> [chrome]   # telas (Playwright); em 127.0.0.1 não há biometria

# testar com o modelo local, na mesma rede do PC (sempre com FORJA_LLM_KEY, senão vai a chave do .env)
cd backend && PORT=3077 FORJA_DB=/tmp/teste.db FORJA_AI=on FORJA_LLM_URL=http://<ip-do-pc>:18080/v1 FORJA_LLM_KEY=local FORJA_LLM_MODEL=Qwen4-35B-A3B node src/server.ts
```

O Node roda os `.ts` direto, sem compilar: importe com a extensão (`./x.ts`), use `import type` para tipos e nada de `enum` ou `private x` no construtor.

## Onde fica cada coisa

```
shared/api.types.ts     o contrato da API. Mudou um campo? O build acusa o lado que ficou para trás
shared/care.ts          as frases de quem não está bem e os telefones de ajuda (o Companion usa os mesmos sem internet)
shared/voice-models.ts  os modelos de voz e a revisão de cada um
backend/src/
  server.ts lambda.ts   entradas: computador e AWS (o mesmo app Express)
  config.ts env.ts paths.ts   toda variável de ambiente é lida em config.ts, uma vez, ao carregar
  modules/<tela>/       <tela>.routes.ts (HTTP) + <tela>.service.ts (regras e banco). index.ts registra todas
  http/                 router (moduleRoutes, catálogo), validate (read), session, webauthn (biometria), store (banco por requisição), app, media, mailer, rate-limit
  db/                   schema.ts (SQL), tables.ts (tipo de cada linha), db.ts (consultas), dynamo.ts (persistência na AWS), images.ts
  game/                 regras: catalog (números), xp, habits, day-close, badges, stats, egos, app-modules, user
  ai/                   assistente (abaixo)
  voice/                fonemas (eSpeak) e proxy dos modelos de voz em /ai
  seed/                 dados de exemplo (POST /api/demo)
  lib/                  dates, when (datas faladas: "amanhã às 10h"), lang, errors, util
backend/scripts/  test/smoke.ts
frontend/src/app/
  screens/<tela>/       .ts (controle) + .html + .scss; janelas e pedaços em subpastas
  service/              uma classe por assunto; só elas chamam a API
  model/                LifeState (GET /api/state com as contas prontas), listas fixas, navigation.ts (menu)
  ui/                   design system próprio (sigo-*). Procure aqui antes de desenhar algo
  layout/               menu, tour, prelúdio, player, avisos      core/  datas, i18n, markdown, zip, base-path
frontend/src/voice/ workers/   voz no aparelho (sem Angular; build-extras.mjs)
infra/                  forja.yml (pilha), bootstrap.sh (cria/atualiza), deploy.sh (publica), api.ts (rotas do API Gateway)
```

**Um nome só em todas as peças:** a tela `#/finance` usa `/api/finance`, em `modules/finance/`, `screens/finance/`, e aparece como `[finance]` nos logs.

| Tela | módulo (abas) | API `/api/…` | Tabelas |
|---|---|---|---|
| Início | `dashboard` (`calendar`) | dashboard, calendar | lê todas |
| Chat do Início | `assistant` | assistant, reminders | chat_conversations, chat_messages, reminders, media |
| Personas | `personas` | personas | personas, persona_sources |
| Vision board | `vision-board` | vision-board | vision_items, media |
| Identidade | `identity` | identity | users.settings; mostra weekly_plans e diary_entries |
| Metas | `goals` | goals, weeks | goals, goal_actions, weekly_plans |
| Rotina | `routine` | routine | routine_blocks |
| Hábitos | `checklist` (no menu, também `vices` e `egos`) | checklist, habits | habits, habit_logs, combos |
| Diário | `diary` | diary, diary-emotions | diary_entries |
| Notas | `notes` | notes | notes, note_links |
| Vícios, Egos e o botão Fluir | `vices` (`channelings`, `egos`); em Módulos se chama Autocontrole | vices, channelings, egos | vices, relapses, channelings, ego_reflections |
| Desafios | `challenges` (`quests`) | challenges, quests | challenges, quests |
| Treinos | `workouts` | workouts | workout_plans, workout_sessions |
| Finanças | `finance` | finance | finance_entries, finance_recurring, savings_goals |
| Vídeos | `videos` | videos, shorts, music | video_categories, video_channels, videos, saved_videos |
| Perfil | `profile` | profile, modules, extensions, progress, xp, badges, stats, rules, catalog, onboarding | users.settings (JSON), xp_events, badges |
| sem tela | `auth`, `core`, `voice` | auth · state, export, import, demo, data · voice | users, api_tokens, auth_tokens, passkeys |

Desligar um módulo (Perfil → Módulos) esconde a tela e pausa as regras dela. Quem liga e desliga cada parte é o `PARENT` de `game/app-modules.ts`; em que tela ela aparece como aba é o `TABS` de `model/navigation.ts`. Os dois podem ser diferentes: Vícios e Egos são abas de Hábitos, mas ligam pelo módulo Autocontrole.

## Backend: como uma requisição anda

`router.ts` abre o banco da pessoa (`withStore`) → confere o token → fecha os dias que passaram (`closeDays`) → roda a rota numa transação → responde. Leitura devolve o recurso; escrita devolve `{ data, effects }` (XP, medalhas e nível que vieram junto). Erro: `{ error: { code, message } }`.

```ts
const route = moduleRoutes('vices');
route('POST', '/api/vices', { status: 201, tag: 'Vices', summary: 'O que faz…', body: { name: 'exemplo' } }, ({ user, xp, params, query, body }) => {
  const { name, clean_days } = read(body, { name: required(text), clean_days: int });   // confere e já dá o tipo
  return vices.create(user, name, clean_days);
});
```

- `summary`, `body` e `query` não são enfeite: viram o `GET /api`, o `docs/API.md`, as rotas do API Gateway e **o que a IA sabe sobre a rota**.
- Banco: `rowsOf`, `rowOf`, `owned` (404 se não for da pessoa), `insert`, `update`, `remove`. Sempre filtrado pela pessoa.
- Só `addXp(xp, …)` e `undoXp` mexem em XP; os valores ficam em `RULES` (`game/catalog.ts`).
- A gamificação é opcional (`settings.gamification`, desligada por padrão). Tela, aviso ou resposta da IA que fale de XP, nível, medalha, combo, escudo ou quest precisa servir nos dois modos: `life().gamified` e `life().named()` no frontend, `user.settings.gamification` no backend.
- Rota que outro app do ecossistema pode chamar leva `apps: ['companion']`; sem isso, o token dele recebe 403. As chamadas que a IA faz por dentro passam (`INNER_PROOF`, `http/store.ts`).
- Rota que espera algo de fora (IA, YouTube, e-mail) leva `async: true`: sem transação automática. Chame `saveNow()` antes da parte lenta e grave o que vem depois dela com `saveLate()`, que refaz a gravação se outra aba mudou os dados durante a espera.
- Texto que o servidor devolve: `tr('português', 'english')`. A língua vem no cabeçalho `x-lang`.

**Banco em dois modos, mesmo código.** `file`: `backend/data/forja.db`. `dynamo`: cada requisição usa um SQLite em memória com os dados de **uma** pessoa, carregado do DynamoDB se a versão mudou; no fim só as linhas alteradas são gravadas, numa transação que exige a versão lida (conflito recarrega e repete). Por isso: nada de consulta que cruze pessoas, nem banco guardado em variável de módulo. `media.data` chega vazio: chame `loadMedia(ids)` antes de ler os bytes.

## Receitas

| Quero | Faça |
|---|---|
| mudar um campo da API | `shared/api.types.ts`, o service do backend, a tela. `npm run build` mostra o que faltou |
| rota nova | em `<tela>.routes.ts` + `npm run docs`. Na AWS ela nasce sozinha no deploy |
| tela nova | `modules/<nome>/` + linha em `modules/index.ts` e em `MODULES`; `screens/<nome>/` + `app.routes.ts` + `NAV_LADDER` + tour (`tour-stops.ts`) + guia da IA (`ai/guide.ts`), na mesma ordem |
| tabela nova | `db/schema.ts`, `db/tables.ts` e `USER_TABLES` (entra sozinha no backup) |
| coluna nova | `db/schema.ts` em `ADDED_COLUMNS` (bancos que já existem ganham ao abrir) e `db/tables.ts` |
| texto novo na tela | em português no `.html` + a linha em inglês em `core/i18n/en.dictionary.ts` |
| a IA criar algo novo | uma linha em `CREATORS` (`ai/app-tools.ts`), apontando para a rota |
| Lambda própria para um módulo | `LAMBDA_OF` em `infra/api.ts` + a função em `infra/forja.yml` |
| mudar o que a pessoa vê | atualize também `docs/GUIA.md` (voz: `docs/VOZ.md`) |

## Assistente (`backend/src/ai/`)

**A IA está desligada desde 01/01/2027, por decisão do dono** (`FORJA_AI`, em `config.ts`): no Sigo responde o cérebro local, e quem conversa é o modelo do celular, no app do Companion. As personas e os botões de ler foto saíram da tela, mas o código fica: procure por `PERSONAS DESLIGADAS` e `IA DESLIGADA`. O Teacher usa os mesmos parâmetros `/forja/env/FORJA_LLM_*`: não apague. O que segue vale com ela ligada.

`brain.ts` responde: monta o papel (`roles/sigo-role.ts` ou `persona-role.ts`), chama o modelo (`llm.ts`, API no formato OpenAI; em produção, o Qwen4 do PC do dono) e roda as ferramentas, até 6 rodadas por mensagem. Sem chave, ou se a IA falhar, responde o cérebro local (`local/`, só regras); se ela falhou e ele não entendeu, avisa que está sem a IA (`outage`).

`care.ts` cuida de quem não está bem: regras para o modelo e uma rede que não depende dele. Mudou o jeito de responder sem a IA, ou criou um papel novo? `test/care.test.ts` precisa continuar passando, e telefone de ajuda só muda com fonte oficial.

- **Só três ferramentas do app, por decisão do dono:** `consultar`, `criar`, `marcar_feito` (`app-tools.ts`), mais `pesquisar_web` (`web-search.ts`), que ele pediu porque a IA chutava fatos do mundo. Para a web vai só a frase da pesquisa, limpa por `personal-data.ts`; ela só existe com o OpenRouter, então hoje está fora do ar em produção. Editar e apagar ficam nas telas. As de `tools.ts` são do cérebro local e de `POST /api/assistant/tools/:name`.
- `guide.ts` diz à IA como o app funciona, a situação da pessoa e os próximos passos; `day-plan.ts` faz o roteiro do dia. As listas saem do código, nunca do modelo.
- `interrupt.ts`: mensagem com `interrupt: true` (o Companion manda quando a pessoa fala por cima) para a resposta que ainda vinha na mesma conversa, mesmo em outra Lambda. Só fechar a conexão não para nada: a resposta termina e fica guardada.
- `context.ts` mantém tudo em `FORJA_LLM_CONTEXT` tokens (o excesso vira resumo) e põe data e hora nas falas antigas; sem isso a IA repetia a hora de ontem.
- Persona = prompt próprio + notas ligadas, presa à conversa, sem as ferramentas do app.
- Teste sempre em conversa longa, na mesma `conversation_id`: é onde ela diz que fez sem fazer. Cada mensagem custa uma chamada.

## Servidor do modelo (LLM local)

```
forja-backend-assistant ──HTTPS + senha──► Tailscale Funnel (endereço público .ts.net)
                                              └─► PC do dono: proxy que confere a senha ─► Basalt em 127.0.0.1:18080/v1 ─► RTX 5060 Ti
```

| Peça | O quê |
|---|---|
| Máquina | PC do dono: Windows 11 + WSL2 (Ubuntu 24.04, Docker), RTX 5060 Ti com 16 GB de VRAM, 32 GB de RAM |
| Motor | Basalt 0.11.0, feito para RTX 50. API no formato OpenAI, com ferramentas. Sem senha própria |
| Modelo | `Qwen4-35B-A3B` (MoE: 35B no total, ~3B ativos por token), pacote STQ de 3 bits (IQ3), decodificação especulativa |
| Contexto | até 262.144 tokens, KV `int8`. O Sigo usa no máximo `FORJA_LLM_CONTEXT` (32 mil); uma mensagem comum ocupa ~5,5 mil |
| Raciocínio | `reasoning_effort` em toda chamada, vindo de `FORJA_LLM_REASONING` (`low`). O modelo aceita `none`, `low`, `high`, `xhigh` |
| Velocidade | no gerador: 143 tok/s em prosa, 207 em código. Pelo Sigo, em `low`: 0,4 a 4,6 s por mensagem (medido na rede local, em 26/12/2026) |
| Instalação | repositório `qwen4-35b-a3b-5060ti` do dono; ajustes em `~/llm-qwen4/qwen4.env`, serviço `qwen4.service` no WSL |

**O que muda no Sigo:**

- **Uma mensagem por vez** (1 slot): duas pessoas falando juntas entram em fila.
- **Só texto.** Foto precisa de um modelo que leia imagem (o Basalt tem `Q4_VISION=dynamic`, desligado e não testado com o Sigo). PDF e `pesquisar_web` dependem do OpenRouter.
- **Sem o PC, não há IA.** Ele tem de estar ligado, sem suspender e com o dono logado no Windows (nada sobe antes do login). Faltou, o cérebro local assume e avisa. Não há troca automática para o OpenRouter.
- A Tailscale entra pela **Funnel** porque a Lambda fica fora de VPC e não participa da rede privada. Uma EC2 de ponte quebraria o custo zero.

**Configuração em produção**, no SSM `/forja/env/` (as Lambdas leem ao ligar):

| Parâmetro | Qwen4 local (hoje) | OpenRouter (reserva) |
|---|---|---|
| `FORJA_LLM_URL` | endereço `.ts.net` terminado em `/v1` | apagar o parâmetro |
| `FORJA_LLM_MODEL` | `Qwen4-35B-A3B` | `qwen/qwen4-35b-a3b` ou `meta/muse-glimmer-1.5` |
| `FORJA_LLM_KEY` (SecureString) | a senha do proxy | a chave do OpenRouter |
| `FORJA_LLM_REASONING` | `low` | `low` |

Mudou algum? `gh workflow run deploy.yml --ref main` reinicia as Lambdas com os valores novos. Troque URL, modelo e chave juntos: com a URL errada, a senha de um vai para o outro.

**A IA não respondeu?** `aws logs tail /aws/lambda/forja-backend-assistant --since 1h --region sa-east-1 | grep "IA falhou"`: `401` é senha errada, `402` é crédito do OpenRouter no fim, tempo esgotado ou erro de conexão costuma ser o PC desligado, suspenso ou ainda carregando o modelo.

## Frontend

- `StateService` guarda o `LifeState` num signal: a ação chama o serviço, a API responde, o estado é buscado de novo e a tela se redesenha. `write()` devolve `null` se a API recusou (o aviso já apareceu).
- Janelas: `modal.open(Componente, { inputs })`, `modal.confirm(…)`, `modal.closeAfter(promessa)`.
- Peça usada por mais de uma tela entra em `app/shared.ts` (cada tela baixa um arquivo só; o build falha se faltar).
- O app roda em `/` e em `/prod/`: use `BASE_PATH` e `mediaUrl()`, nunca caminho que começa com `/`. Rotas ficam depois do `#`.
- **Sem conexão, só o `ConnectionService` tenta de novo.** Tela registra `reloadWhenBack(resource)`; um `effect` que recarrega ao ver erro vira milhares de pedidos.
- Imagens da pessoa: `<sigo-media-image>` (4 por vez), porque a conta só roda 10 Lambdas ao mesmo tempo.
- Inglês: o `Translator` troca o texto já desenhado pelo dicionário. Monte a frase inteira num `{{ }}` só; o que a pessoa escreveu leva `translate="no"`. O que falta aparece em `sigoTranslator.missing` no console.
- Cache: arquivo com hash no nome vale um ano; páginas, `sw.js` e `voz-*.js` são conferidos sempre. A regra está em `http/app.ts` e em `infra/deploy.sh`: mude os dois. Ícone novo: suba o `?v=N` nos `.html` e manifests.
- Voz (detecção, Bem-te-vi, Moonshine e Whisper, Paradee, "Só a minha voz") roda no aparelho, em workers. Leia as armadilhas em [docs/VOZ.md](docs/VOZ.md) antes de mexer.
- **O Companion copia a voz daqui**, num commit fixo: `src/voice/`, `src/workers/`, `shared/` e algumas peças de `app/core/`. Consertou a voz? Leve para lá com `npm run voz -- <commit>`, no repositório dele. `/companion.html` só redireciona para o endereço novo.

## Nuvem (AWS)

Região **`sa-east-1`**, tudo na pilha CloudFormation **`forja`** (`infra/forja.yml`). No ar: `https://kp9ygt9nqh.execute-api.sa-east-1.amazonaws.com/prod/`

```
navegador ─► API Gateway forja-api (prod) ─┬─ /api/assistant, /api/reminders ─► forja-backend-assistant ─► Tailscale Funnel ─► Qwen4 no PC do dono (fora da AWS)
                                           ├─ /api/voice ─────────────────────► forja-backend-voice
                                           └─ o resto, /media e o site ───────► forja-backend-app
                       as 3 Lambdas ─► DynamoDB forja-data · SSM /forja/env/* · SES · CloudWatch Logs
```

`<conta>` = o número da conta, que não fica aqui porque o repositório é público: `gh variable get AWS_ROLE_ARN` ou `aws sts get-caller-identity`.

| Peça | Nome / ARN | Configuração |
|---|---|---|
| API | `arn:aws:apigateway:sa-east-1::/restapis/kp9ygt9nqh` | REST regional, resposta em streaming, 20 req/s (pico 40) |
| Lambda app | `arn:aws:lambda:sa-east-1:<conta>:function:forja-backend-app` | 512 MB, 30 s. Todas as telas e o site |
| Lambda assistente | `…:function:forja-backend-assistant` | 512 MB, 300 s |
| Lambda voz | `…:function:forja-backend-voice` | 1024 MB, 60 s (eSpeak) |
| Banco | `arn:aws:dynamodb:sa-east-1:<conta>:table/forja-data` | chave `pk` + `sk`, 25/25, proteção contra exclusão |
| Arquivos | S3, saída `BucketName` da pilha | `site/`, `site/ai/` (modelos de voz), `releases/` (zips, 14 dias) |
| Segredos | `arn:aws:ssm:sa-east-1:<conta>:parameter/forja/env/*` | viram variáveis de ambiente quando a Lambda liga: `FORJA_LLM_*`, `FORJA_MAIL_FROM`, `FORJA_PUBLIC_URL`, `FORJA_ORIGIN_SECRET` |
| Logs | `arn:aws:logs:sa-east-1:<conta>:log-group:/aws/lambda/forja-backend-*` | 14 dias; uma linha por chamada: `[finance] POST /api/finance/entries 201 84ms` |
| Permissões | `arn:aws:iam::<conta>:role/forja-backend` · `role/forja-github-deploy` | a das Lambdas · a do GitHub (OIDC, sem chave, só a `main`) |
| Fora do fluxo | SES (e-mails) · Budget `forja-mensal` | alerta acima de US$ 1 |

- As 3 Lambdas são Node 22 arm64 com **o mesmo pacote**: `lambda.mjs` (esbuild junta `backend/src`), `node_modules` e `site/`. A divisão é pelo jeito de rodar, não por tela. `lambda.ts` sobe o Express numa porta local e repassa cada evento.
- **CloudFront está desligado** (`EnableCdn=false`, a conta espera liberação): por isso o site sai da Lambda. Ligado, o site vai para o S3 e a API só aceita quem traz `X-Forja-Origin`.
- Chaves do DynamoDB: `U#<pessoa>` / `<tabela>#<rowid>` (a linha em JSON) e `/#meta` (versão); `E#<e-mail>`, `T#<hash do token>`, `P#<hash da passkey>`, `M#<imagem>` → dono; `S#<nome>` (segredo que as Lambdas dividem); `X#<pessoa>` (a última interrupção, `ai/interrupt.ts`); `B#<pessoa>#<imagem>` (bytes, em partes).

**Deploy** (`.github/workflows/deploy.yml`, uns 2 min): testes unitários → build com tipos → smoke num banco de teste → `infra/deploy.sh` (pacote das Lambdas → rotas → site → `/api/health`). Mudou `forja.yml`? O deploy não aplica: rode `infra/bootstrap.sh` com credenciais de administrador.

```bash
gh run watch <id> --exit-status                                               # acompanhar o deploy
aws logs tail /aws/lambda/forja-backend-app --since 1h --region sa-east-1     # erros
aws cloudformation describe-stacks --stack-name forja --region sa-east-1 --query 'Stacks[0].Outputs'
npm run nuvem                                                                 # o app daqui com os dados da nuvem
```
