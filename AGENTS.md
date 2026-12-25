# AGENTS.md

Guia para agentes de código (Claude Code, Codex e afins) que mexem neste repositório. Para usar a API do app, veja [docs/API.md](docs/API.md) e `GET /api`.

## O projeto

**Sigo** é um sistema de vida gamificado: backend Node.js + Express + SQLite (`backend/`) e um app web sem framework (`frontend/`). O frontend é só uma interface sobre a API REST, então tudo o que o app faz também dá para fazer por curl. Visão geral: [README.md](README.md). Como as partes se encaixam: [docs/GUIA.md](docs/GUIA.md). A voz no aparelho por dentro: [docs/VOZ.md](docs/VOZ.md). Na nuvem: [docs/ARQUITETURA.md](docs/ARQUITETURA.md) e [docs/DEPLOY.md](docs/DEPLOY.md).

Textos do app, docs e mensagens de commit são em português do Brasil. Nomes de rotas, campos JSON, códigos de erro, telas e módulos são em inglês. O app também tem inglês (EUA): veja **Idiomas** abaixo.

**Nome e marca.** O app se chama **Sigo** ("eu sigo"; em inglês soa como *see·go*: ver e ir). É masculino: "o Sigo", "do Sigo", "no Sigo". O nome visível vem de `APP` em `frontend/src/core.js`; os textos da IA e dos e-mails ficam no backend (`agent/*.js`, `mailer.js`). O ícone é um ponto, um caminho em S e uma seta, em laranja sobre o fundo escuro: `ic('sigo')` em `core.js`, `frontend/public/favicon.svg` e os PNGs (`icon-192`, `icon-512`, `icon-maskable-512`, `apple-touch-icon`). A palavra de ativação da voz é "Sigo" (`VZ_WAKE` em `voz.js`). O companion de chat e voz se chama **Faísca**.

**"forja" é o nome interno antigo, e fica.** O repositório, a pilha e os recursos da AWS (`forja`, `forja-backend-*`, `forja-data`, `/forja/env/`), as variáveis `FORJA_*`, as chaves do navegador (`forja.token`, `forja.v1`…), o cache do service worker (`forja-shell-*`), o cabeçalho `X-Forja-Origin` e o `data/forja.db` continuam com o nome antigo. Trocar deslogaria todo mundo, apagaria preferências e recriaria recursos com dados na AWS. Não renomeie, e não mostre "Forja" para a pessoa. O remetente dos e-mails ainda está como "Forja <...>" no SSM; o `mailer.js` troca o nome por Sigo na hora de enviar.

**Um nome por tela, igual em todas as peças:** a tela `#/finance` usa as rotas `/api/finance/...`, que ficam em `backend/server/modules/finance.js`, aparecem como `[finance]` nos logs e, na AWS, como `/api/finance` no API Gateway. Tela nova: crie o módulo com esse nome e acrescente-o em `MODULES` (`backend/server/app.js`). Os nomes antigos em português (`#/financas`, módulo `financas`) continuam aceitos como apelido.

**Barra lateral:** uma escada fixa, sem reordenar (`NAV_LADDER` em `frontend/src/views1.js`): Início | Vision board, Metas | Rotina, Checklist | Diário, Notas | Autocontrole, Desafios, Treinos | Finanças, Vídeos | Perfil. Sem logo: em cima o Canalizar, embaixo o avatar (é o Perfil). O Assistente não é tela: é a barra "Fale com o Sigo" do Início, que abre a conversa ali mesmo (`homeChat()` em `views8.js`, com o mic do modo voz e tela cheia); `#/assistant` abre o Início com ela aberta (`views15.js`). Sem botões flutuantes. Tela nova entra no degrau certo da escada, e na mesma posição do Tour e de `TELAS`. O mapa "Como o Sigo se conecta" é o prelúdio que aparece logo depois do login, antes do Início (`preludeShow()` em `frontend/src/views15.js`, chamado pelo `client.js`; de novo pelo menu Mais), e desenha a mesma escada (`FMAP_NODES`/`FMAP_EDGES`): módulo novo que soma XP ou alimenta as metas ganha uma caixa e uma ligação lá.

**Telas com abas:** Início (Hoje, Histórico), Autocontrole (Vícios, Canalizar, Egos) e Desafios (30 dias, Quests). Cada aba mantém o próprio nome em todas as peças (`#/quests`, `/api/quests`, `modules/quests.js`), mas não é um módulo à parte no menu nem em Perfil → Módulos: liga e desliga junto com a tela que a contém. O mapa fica em `MODULE_PARENT` (`backend/server/engine.js`) e `TAB_PARENT`/`TABS` (`frontend/src/views1.js`); mudou um, mude o outro.

## Rodar e testar

```bash
npm install
npm start                     # gera o frontend e sobe em http://localhost:3000
npm test                      # smoke da API contra o servidor em :3000
npm run test:unit             # testes unitários (frontend/test/), sem servidor
```

- Para testar sem mexer nos dados reais, suba outro servidor com banco próprio: `cd backend && PORT=3077 FORJA_DB=/caminho/teste.db node server.js`, e rode `node test/smoke.js http://127.0.0.1:3077`. Use `POST /api/demo` numa conta de teste para ter dados de exemplo.
- `FORJA_LLM_KEY=` (vazia) desliga a IA nesse servidor. O smoke funciona com ou sem IA: com ela ligada, só confere que o assistente responde, e cada mensagem custa uma chamada ao OpenRouter.
- `npm run test:unit` roda os testes de `frontend/test/` (também no deploy, antes do smoke). Hoje eles protegem os downloads dos modelos de voz no Safari: sem credenciais e sem cabeçalhos extras (`frontend/public/voz-rede.js`).
- `backend/test/ui.py` (Playwright) passa por todas as telas: `python3 backend/test/ui.py <url> <pasta-de-prints>`.
- Ao parar um servidor de teste, mate só o PID da porta que você subiu (`lsof -tiTCP:3077 -sTCP:LISTEN`), nunca `node` em geral.

## Depois de mudar

| Mudou | Faça |
|---|---|
| `frontend/src/*` ou `frontend/public/*` | `bash frontend/build.sh` (o `frontend/dist/` vai para o git) |
| ícones, manifest ou arquivos que o PWA guarda | suba a versão de `CACHE` em `frontend/public/sw.js` (`forja-shell-vN`; o prefixo fica) |
| uma rota (caminho, resumo, corpo de exemplo) | `npm run docs` para regerar `docs/API.md` |
| comportamento que a pessoa vê | atualizar `docs/GUIA.md` (e `docs/VOZ.md`, se for voz) |
| arquivo novo ou variável de ambiente | atualizar a árvore de pastas e a tabela de variáveis no `README.md` |
| um módulo novo, ou rota com prefixo novo | nada na AWS: o deploy gera as rotas do API Gateway a partir do catálogo (`infra/api.js`). Módulo que precisa de Lambda própria: `LAMBDA` em `infra/api.js` e uma função em `infra/forja.yml` |

## Como o código é organizado

- **Rotas** se registram dentro do módulo da tela com `const route = require('../app').moduleRoute('<módulo>')` e `route(método, caminho, meta, handler)`. O `meta` vira o catálogo de `GET /api`, o `docs/API.md` e as rotas do API Gateway (`infra/api.js`), então escreva `summary` e `body` de exemplo. Handlers síncronos rodam numa transação. Os que esperam rede usam `async: true` e abrem as próprias transações.
- **Banco, dois modos com o mesmo código:** `db` (`backend/server/db.js`) aponta para o banco da requisição atual. No computador é o arquivo SQLite. Na AWS (`FORJA_STORE=dynamo`) é um SQLite em memória com os dados de uma pessoa, carregado do DynamoDB e gravado de volta no fim da requisição (`store-dynamo.js`). Por isso: não guarde `db.prepare(...)` em variável no nível do módulo, não consulte dados de duas pessoas na mesma requisição, e em rota `async` que demora (IA) chame `saveNow()` antes da parte lenta. Para testar o modo dynamo, veja [docs/DEPLOY.md](docs/DEPLOY.md#testar-o-modo-dynamo-no-computador).
- **AWS:** `infra/` (CloudFormation, bootstrap e deploy). Push na `main` publica sozinho (`.github/workflows/deploy.yml`). Desenho e decisões de custo: [docs/ARQUITETURA.md](docs/ARQUITETURA.md). O que pode custar dinheiro e como ficar no grátis: [docs/DEPLOY.md](docs/DEPLOY.md).
- Escritas devolvem `{ data, effects }`. O XP passa pelo `ctx` (`E.ctxFor(u)`) e pelas regras de `engine.js`.
- **Assistente:** `brain-ai.js` manda a conversa para um modelo com API no formato OpenAI (hoje Muse Glimmer 1.5 pelo OpenRouter, com raciocínio mínimo: ele não deixa desligar, e os tokens do raciocínio contam dentro de `max_tokens`) e cai para `brain-local.js` (regex, sem IA) se der erro. O cérebro local usa as ferramentas de `agent/tools.js`, que também servem a `POST /api/assistant/tools/:nome`.
- **A IA tem só três ferramentas** (`agent/essenciais.js`): `consultar`, `criar` e `marcar_feito`. Foi decisão do dono do projeto: poucas ferramentas claras em vez de dar a API inteira (um modelo pequeno erra menos e o prompt fica curto). Editar, mover e apagar ficam nas telas, e a IA diz onde. Para a IA criar um tipo novo, acrescente uma linha em `CRIAR` apontando para a rota; os campos vêm do `summary` e do `body` de exemplo da rota, então escreva os dois completos (valores aceitos e campos que andam juntos).
- **Personas** (`agent/personas.js`, rotas em `modules/personas.js`, tela `#/personas` em `frontend/src/views14.js`): prompt próprio e notas ligadas (nota, pasta ou tag) como base de conhecimento. Sem as ferramentas do app e sem o cérebro local; as notas vão inteiras até 40% do limite e, passando disso, por `consultar_notas`, com conferência de resposta sem leitura (o modelo inventa o conteúdo pelo título). A persona fica presa à conversa (`chat_conversations.persona_id`). Notas `privada` nunca entram. Os modelos prontos ficam em `TEMPLATES`.
- **Fotos (`GET /media/:id`):** a conta da AWS roda no máximo 10 Lambdas ao mesmo tempo, e cada foto é uma chamada. Na AWS, a foto sai pelo caminho curto (`mediaFast` em `store-dynamo.js`: dono pelo `M#`, bytes pelo `B#`, sem carregar os dados da pessoa); erro ou bytes vazios respondem com `Cache-Control: no-store` (o cache de um ano é só para a foto certa). Na tela, telas com muitas fotos usam `data-msrc` no lugar de `src` (fila de 4 por vez, `mqPump` em `frontend/src/views1.js`), e toda foto de `/media/` ganha novas tentativas e o aviso **Tentar de novo**.
- **Backup em .zip:** montado e lido no navegador (`frontend/src/views3.js`: `zipMake`, `zipRead`, `notesMd`, com `CompressionStream`), sem dependência nem rota nova. Quem restaura é o `backup.json` (o mesmo JSON de `GET /api/export` → `POST /api/import`); as `.md` em `notas/<pasta>/` (cofre em `notas/Cofre/`) são só a cópia legível e o import as ignora. Tabela nova em `USER_TABLES` entra no backup sozinha.
- **Faísca (companion):** `companion.html`, gerada pelo `build.sh` com os mesmos arquivos do app e `frontend/src/companion.js` por último (antes do `client.js`). Ele troca só a casca (`shell`), marca `window.FORJA_CP` e prende a tela em `#/assistant`, que só ali desenha o painel do chat (`homeChat(true)`, aberto e na altura toda); links para outras telas abrem o Sigo (`index.html`). Por isso, mudança no chat, na voz ou no `shell` do app vale para os dois: teste também a `companion.html`. Manifest próprio (`companion.webmanifest`, `id` e `scope` em `./companion`).
- **Guia:** `agent/guia.js` tem a cadeia, o dia a dia e as telas (`TELAS`, a mesma ordem do Tour em `frontend/src/views9.js`: mudou uma tela, mude os dois) e calcula a situação da pessoa e os próximos passos a cada mensagem. O **roteiro do dia** (`roteiro(u)`) também mora lá: o que falta hoje nas telas de todo dia (`DAILY`: Checklist, Metas, Rotina e Diário, as ligadas), com feito/falta conferido nos dados. A lista sai do código, nunca do modelo; a IA só conduz. `POST /api/assistant/roteiro/start` abre o dia uma vez, sem chamar a IA.
- **Limite de contexto:** `agent/contexto.js` estima os tokens (~3,2 caracteres por token; no teste ficou ~2% acima do que o OpenRouter contou) e mantém tudo dentro de `FORJA_LLM_CONTEXT` (32000). Passou, as mensagens antigas viram resumo em `chat_conversations.summary`. O resumo guarda só o que foi conversado, nunca dados do app, porque a IA passava a responder do resumo em vez de consultar.
- Testar a IA: `node` com `POST /api/assistant/messages` numa conta de teste, sempre na mesma `conversation_id`. Em conversa longa aparecem erros que mensagens soltas escondem (dizer que fez sem fazer, responder sem consultar). Para testar o resumo sem gastar muito, suba o servidor com `FORJA_LLM_CONTEXT=10000`; a resposta traz `context.prompt_tokens` e `context.compacted`.
- **Voz:** ouvir e falar rodam no navegador (`frontend/src/voz.js`, workers `frontend/public/voz-ouvido.js` e `voz-fala.js`). Os fonemas são feitos no servidor (`backend/server/voz/fonemas.js`), e os modelos passam pelo proxy `/ai` (`voz/arquivos.js`). Antes de mexer, leia as armadilhas em [docs/VOZ.md](docs/VOZ.md): não "corrija" o `æ`, o `y` e o `w` do eSpeak, mantenha o filtro de cache do service worker e mantenha os workers usando o `voz-rede.js` (downloads de `/ai` sem credenciais; sem isso o Safari bloqueia).
- **Sem OCR no app:** fotos e PDFs vão para a IA. O app só faz STT e TTS no aparelho.

## Frontend por dentro

- **Sem framework e sem bundler:** `frontend/build.sh` concatena `i18n.js`, `i18n-en.js`, `core.js`, `views1.js` … `views15.js` (com `voz.js` entre `views9` e `views10`) e por último o `client.js`, num `<script>` só dentro de `dist/index.html`, junto com o `style.css`. A `dist/companion.html` (Faísca) é a mesma lista com `companion.js` antes do `client.js`.
- **A ordem importa:** tudo vive no mesmo escopo. Uma `function` declarada depois substitui a de antes, e o `render` é embrulhado em camadas (`const _render = render; render = () => { ... }`) em `views4`, `5`, `8`, `10`, `11`, `13`, `15` e `companion.js`. A última camada roda primeiro. Antes de mudar `render`, `shell` ou uma tela, procure com grep quem já a embrulha.
- **Onde fica cada coisa:** `core.js` (estado, ícones `P`/`ic()`, `APP`, medalhas), `views1.js` (rotas `ROUTES`, apelidos `ROUTE_ALIASES`, escada `NAV_LADDER`, abas, fila de fotos), `views2.js` (Rotina e Canalizar), `views3.js` (casca `shell()` e barra lateral, Perfil, Finanças, onboarding, backup .zip), `views4.js` (Metas, Vision board, Vídeos, acesso por API), `views5.js` (música e Shorts), `views6.js` (Notas e mapa), `views7.js` (Módulos e instalar como app), `views8.js` (chat do Início: `homeChat()`, anexos, lembretes, roteiro do dia), `views9.js` (Tour), `voz.js` (modo voz), `views10.js` (Vícios), `views11.js` (Início e Checklist), `views12.js` (Diário, Quests, Desafios, Treinos, Calendário, Egos), `views13.js` (menu Mais e atalhos), `views14.js` (Personas), `views15.js` (mapa do sistema e prelúdio), `client.js` (API, login, `refresh()`).
- **Idiomas (`i18n.js` e `i18n-en.js`):** o código continua escrito em português. Em inglês (`LANG === 'en'`, escolha em `localStorage['forja.lang']` ou língua do aparelho), um `MutationObserver` troca o texto já desenhado pelo dicionário `I18N_EN_TXT` ("português = inglês", uma linha por texto): nós de texto e os atributos `placeholder`, `title`, `aria-label` e `alt`. Na busca, `#` é qualquer número e `{}` é qualquer texto ("Hábito criado: {} = Habit created: {}"); frases compostas com " · ", ". ", ": " são traduzidas parte por parte. O que a pessoa escreveu fica de fora (`I18N_NO`: `translate="no"`, `.md`, mensagens do chat, diário; e o valor de campos). Texto fora da tela (voz, `prompt()`) usa `t('texto')`; datas usam `LOCALE`, e `DOW_S`/`MES` já vêm na língua. **Texto novo na tela? Acrescente a linha em `i18n-en.js`.** Para achar o que falta, abra o app em inglês e veja `I18N_MISS` no console (tudo o que apareceu sem tradução). Mudar de língua recarrega a página.
- **Ações:** botões usam `data-a="nome"` e chamam `A.nome(el)`; `data-c` é para `change`. Dicas da tela ficam em `TIPS.<tela>`.
- **Service worker** (`frontend/public/sw.js`): rede primeiro, cache só como reserva sem internet.

## Nuvem (AWS)

Tudo numa pilha CloudFormation (`infra/forja.yml`, pilha `forja`, região `sa-east-1`), pensada para caber no grátis. Desenhos e decisões: [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

- **API Gateway REST** (`forja-api`, estágio `prod`): uma rota por módulo, geradas pelo deploy a partir do catálogo de rotas (`infra/api.js`), com resposta em streaming.
- **3 Lambdas** (Node 22, arm64, fora de VPC), todas com o mesmo pacote e o mesmo `backend/lambda.js`: `forja-backend-app` (512 MB, 30 s, as telas), `forja-backend-assistant` (512 MB, 300 s, assistente e lembretes) e `forja-backend-voice` (1024 MB, 60 s, fonemas do eSpeak). A conta roda no máximo 10 Lambdas ao mesmo tempo.
- **DynamoDB** `forja-data`: uma tabela, provisionada 25/25, com proteção contra exclusão. Cada requisição carrega os dados de uma pessoa num SQLite em memória e grava de volta (`store-dynamo.js`).
- **Site:** hoje sai do próprio API Gateway, pela Lambda app (`EnableCdn=false`, endereço `https://kp9ygt9nqh.execute-api.sa-east-1.amazonaws.com/prod/`). Com o CloudFront liberado na conta, vai para o S3 + CloudFront, e a API só aceita chamadas com o segredo `X-Forja-Origin`.
- **S3:** o site, os modelos de voz (`/ai/*`) e os zips das Lambdas. **SSM** `/forja/env/*`: segredos e configuração, que viram variáveis de ambiente na Lambda. **SES:** e-mails da conta. **CloudWatch Logs:** 14 dias. **Budgets:** alerta acima de US$ 1. A IA (OpenRouter) fica fora da AWS.
- **Deploy:** push na `main` → `.github/workflows/deploy.yml` (GitHub entra por OIDC, sem chave) → testes unitários → smoke contra um banco de teste → `infra/deploy.sh` (gera o frontend, empacota e publica as Lambdas, atualiza as rotas e o site). Acompanhe com `gh run watch <id> --exit-status` e confira o endereço de produção com curl. Criar ou mudar a pilha: `infra/bootstrap.sh`.

## Regras

- **Segredos:** a chave da IA fica em `.env` na raiz (no `.gitignore`), lida por `backend/server/env.js`. Nunca coloque chave em código, docs, testes ou commit.
- **Dados pessoais:** `backend/import/vida-pessoal/` e `backend/import/vida-pessoal-vision/` têm notas e fotos pessoais. Ficam fora do git, e não publique nem mande para serviços de fora. `backend/data/` (banco e modelos baixados) também fica fora do git.
- Notas com a tag `privada` não podem aparecer em buscas do assistente. Mantenha o filtro `PUBLIC_NOTES` em `tools.js`.
- Notas no cofre (`notes.hidden = 1`) não aparecem em lista, busca, mapa, ligações, metas, personas nem no assistente. Toda consulta nova à tabela `notes` fora de `modules/notes.js` precisa de `AND hidden=0`; dentro dele, use `own()` (exige o cofre aberto) e `vaultOpen(u)`. O cofre abre com a senha do login, só em sessão de login (`api_tokens.vault_until`), nunca por token de API.
- O eSpeak NG (`@echogarden/espeak-ng-emscripten`) é GPL-3 e roda só no servidor. Não o mande para o navegador.
- Trabalhe numa branch e abra PR para `main`. Não faça commit direto na `main`: cada push nela publica na AWS.
- **Custo zero na AWS:** o DynamoDB fica em modo provisionado (25/25, o grátis permanente) e numa tabela só; não troque para on-demand nem crie tabelas. Nada de EC2, RDS, NAT ou API Gateway HTTP. Chaves AWS nunca no repositório: o GitHub entra por OIDC.
