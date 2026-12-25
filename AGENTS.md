# AGENTS.md

Guia para agentes de código (Claude Code, Codex e afins) que mexem neste repositório. Para usar a API do app, veja [docs/API.md](docs/API.md) e `GET /api`.

## O projeto

**Sigo** é um sistema de vida gamificado: backend Node.js + Express + SQLite (`backend/`) e um app web em Angular e TypeScript (`frontend/`). O frontend é só uma interface sobre a API REST, então tudo o que o app faz também dá para fazer por curl. Visão geral: [README.md](README.md). Como as partes se encaixam: [docs/GUIA.md](docs/GUIA.md). A voz no aparelho por dentro: [docs/VOZ.md](docs/VOZ.md). Na nuvem: [docs/ARQUITETURA.md](docs/ARQUITETURA.md) e [docs/DEPLOY.md](docs/DEPLOY.md).

Textos do app, docs e mensagens de commit são em português do Brasil. Nomes de rotas, campos JSON, códigos de erro, telas e módulos são em inglês. O app também tem inglês (EUA): veja **Idiomas** abaixo.

**Nome e marca.** O app se chama **Sigo** ("eu sigo"; em inglês soa como *see·go*: ver e ir). É masculino: "o Sigo", "do Sigo", "no Sigo". O nome visível está escrito nos textos do app (`frontend/src/app`), no `index.html` e nos manifests; os textos da IA e dos e-mails ficam no backend (`agent/*.js`, `mailer.js`). O ícone é um ponto, um caminho em S e uma seta, em laranja sobre o fundo escuro: `sigo` em `frontend/src/app/ui/icon/icons.ts`, `frontend/public/favicon.svg` e os PNGs (`icon-192`, `icon-512`, `icon-maskable-512`, `apple-touch-icon`). A palavra de ativação da voz é "Sigo" (`frontend/src/voice/wake-word.ts`). O companion de chat e voz se chama **Faísca**.

**"forja" é o nome interno antigo, e fica.** O repositório, a pilha e os recursos da AWS (`forja`, `forja-backend-*`, `forja-data`, `/forja/env/`), as variáveis `FORJA_*`, as chaves do navegador (`forja.token`, `forja.lang`…), o cache do service worker (`forja-shell-*`), o cabeçalho `X-Forja-Origin` e o `data/forja.db` continuam com o nome antigo. Trocar deslogaria todo mundo, apagaria preferências e recriaria recursos com dados na AWS. Não renomeie, e não mostre "Forja" para a pessoa. O remetente dos e-mails ainda está como "Forja <...>" no SSM; o `mailer.js` troca o nome por Sigo na hora de enviar.

**Um nome por tela, igual em todas as peças:** a tela `#/finance` usa as rotas `/api/finance/...`, que ficam em `backend/server/modules/finance.js`, aparecem como `[finance]` nos logs e, na AWS, como `/api/finance` no API Gateway. Tela nova: crie o módulo com esse nome e acrescente-o em `MODULES` (`backend/server/app.js`), e a pasta dela em `frontend/src/app/screens/` com a rota em `app.routes.ts`. Os nomes antigos em português (`#/financas`, módulo `financas`) continuam aceitos como apelido.

**Barra lateral:** uma escada fixa, sem reordenar (`NAV_LADDER` em `frontend/src/app/model/navigation.ts`): Início | Vision board, Metas | Rotina, Checklist | Diário, Notas | Autocontrole, Desafios, Treinos | Finanças, Vídeos | Perfil. Sem logo: em cima o Canalizar, embaixo o avatar (é o Perfil). O Assistente não é tela: é a barra "Fale com o Sigo" do Início, que abre a conversa ali mesmo (`screens/dashboard/home-chat/`, com o mic do modo voz e tela cheia); `#/assistant` abre o Início com ela aberta (`app.routes.ts`). Sem botões flutuantes. Tela nova entra no degrau certo da escada, e na mesma posição do Tour e de `TELAS`. O mapa "Como o Sigo se conecta" é o prelúdio que aparece logo depois do login, antes do Início (`frontend/src/app/layout/prelude/`; de novo pelo menu Mais), e desenha a mesma escada (`system-map.data.ts`): módulo novo que soma XP ou alimenta as metas ganha uma caixa e uma ligação lá.

**Telas com abas:** Início (Hoje, Histórico), Autocontrole (Vícios, Canalizar, Egos) e Desafios (30 dias, Quests). Cada aba mantém o próprio nome em todas as peças (`#/quests`, `/api/quests`, `modules/quests.js`), mas não é um módulo à parte no menu nem em Perfil → Módulos: liga e desliga junto com a tela que a contém. O mapa fica em `MODULE_PARENT` (`backend/server/engine.js`) e `TABS`/`PARENT` (`frontend/src/app/model/navigation.ts`); mudou um, mude o outro.

## Rodar e testar

```bash
npm install                   # instala também o frontend (Node 22.22.3 ou mais novo, exigência do Angular)
npm start                     # gera o frontend e sobe em http://localhost:3000
npm --prefix frontend start   # só o frontend, recarregando a cada mudança (http://localhost:4200, com o servidor em :3000)
npm test                      # smoke da API contra o servidor em :3000
npm run test:unit             # testes unitários (frontend/test/), sem servidor
```

- Para testar sem mexer nos dados reais, suba outro servidor com banco próprio: `cd backend && PORT=3077 FORJA_DB=/caminho/teste.db node server.js`, e rode `node test/smoke.js http://127.0.0.1:3077`. Use `POST /api/demo` numa conta de teste para ter dados de exemplo.
- `FORJA_LLM_KEY=` (vazia) desliga a IA nesse servidor. O smoke funciona com ou sem IA: com ela ligada, só confere que o assistente responde, e cada mensagem custa uma chamada ao OpenRouter.
- `npm run test:unit` roda os testes de `frontend/test/` (também no deploy, antes do smoke). Hoje eles protegem os downloads dos modelos de voz no Safari: sem credenciais e sem cabeçalhos extras (`frontend/src/workers/model-fetch.ts`).
- `frontend/test/ui.py` (Playwright) usa o app como uma pessoa: cadastro, todas as telas no computador e no celular, as ações principais conferidas na API e os textos que ficaram sem inglês. Só num servidor de teste, porque cria uma conta: `python3 frontend/test/ui.py <url> <pasta-de-prints> [navegador]`.
- Ao parar um servidor de teste, mate só o PID da porta que você subiu (`lsof -tiTCP:3077 -sTCP:LISTEN`), nunca `node` em geral.

## Depois de mudar

| Mudou | Faça |
|---|---|
| `frontend/src/*` ou `frontend/public/*` | `npm run build` (confere os tipos e gera o `frontend/dist/`, que fica fora do git: o deploy gera o dele) |
| um texto da tela | a linha em inglês em `frontend/src/app/core/i18n/en.dictionary.ts` |
| ícones | suba o `?v=N` no `index.html`, no `companion.html` e nos manifests |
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
- **Personas** (`agent/personas.js`, rotas em `modules/personas.js`, tela em `frontend/src/app/screens/personas/`): prompt próprio e notas ligadas (nota, pasta ou tag) como base de conhecimento. Sem as ferramentas do app e sem o cérebro local; as notas vão inteiras até 40% do limite e, passando disso, por `consultar_notas`, com conferência de resposta sem leitura (o modelo inventa o conteúdo pelo título). A persona fica presa à conversa (`chat_conversations.persona_id`). Notas `privada` nunca entram. Os modelos prontos ficam em `TEMPLATES`.
- **Fotos (`GET /media/:id`):** a conta da AWS roda no máximo 10 Lambdas ao mesmo tempo, e cada foto é uma chamada. Na AWS, a foto sai pelo caminho curto (`mediaFast` em `store-dynamo.js`: dono pelo `M#`, bytes pelo `B#`, sem carregar os dados da pessoa); erro ou bytes vazios respondem com `Cache-Control: no-store` (o cache de um ano é só para a foto certa). Na tela, use `<sigo-media-image>` (`frontend/src/app/ui/media/`): no máximo 4 fotos por vez, com novas tentativas e o aviso **Tentar de novo**. O mesmo limite vale para os arquivos do app: cada tela baixa um arquivo só (`frontend/src/app/shared.ts`).
- **Backup em .zip:** montado e lido no navegador (`frontend/src/app/core/zip.ts` e `backup-files.ts`, com `CompressionStream`; as ações em `service/backup.service.ts`), sem dependência nem rota nova. Quem restaura é o `backup.json` (o mesmo JSON de `GET /api/export` → `POST /api/import`); as `.md` em `notas/<pasta>/` (cofre em `notas/Cofre/`) são só a cópia legível e o import as ignora. Tabela nova em `USER_TABLES` entra no backup sozinha.
- **Faísca (companion):** `companion.html` é uma página própria, em TypeScript puro, montada pelo `build-extras.mjs` com `frontend/src/companion/` num arquivo só (~33 KB, sem o Angular). Faz três coisas: login (`POST /api/auth/login`), chat (`POST /api/assistant/messages` com `stream: true`, NDJSON) e voz em conversa contínua. A voz usa os mesmos workers do app: `voz-ouvido.js` (detecção de fala + Whisper, ouvindo sem parar, rígido enquanto o Sigo fala para o eco não interromper) e `voz-fala.js` (Kokoro: `am_michael` em inglês, `pf_dora` em português), com a saída pela conexão WebRTC local no Chrome (cancelamento de eco). Enquanto o Whisper baixa, ouve pelo reconhecimento do navegador; enquanto o Kokoro baixa, fala com a voz do navegador. Falar por cima interrompe; 3 min sem fala desligam o modo voz; a tela fica acesa (Wake Lock). Divide com o app o token (`forja.token`) e o idioma (`forja.lang`); guarda a conversa aberta em `sigo.cp.conv`. Divide também o código da voz (`frontend/src/voice/`). Tem textos próprios em PT e EN em `texts.ts` (não usa o dicionário do app). Mudou o chat do app? O companion não muda junto. Manifest próprio (`companion.webmanifest`, `id` e `scope` em `./companion`).
- **Guia:** `agent/guia.js` tem a cadeia, o dia a dia e as telas (`TELAS`, a mesma ordem do Tour em `frontend/src/app/layout/tour/tour-stops.ts`: mudou uma tela, mude os dois) e calcula a situação da pessoa e os próximos passos a cada mensagem. O **roteiro do dia** (`roteiro(u)`) também mora lá: o que falta hoje nas telas de todo dia (`DAILY`: Checklist, Metas, Rotina e Diário, as ligadas), com feito/falta conferido nos dados. A lista sai do código, nunca do modelo; a IA só conduz. `POST /api/assistant/roteiro/start` abre o dia uma vez, sem chamar a IA.
- **Limite de contexto:** `agent/contexto.js` estima os tokens (~3,2 caracteres por token; no teste ficou ~2% acima do que o OpenRouter contou) e mantém tudo dentro de `FORJA_LLM_CONTEXT` (32000). Passou, as mensagens antigas viram resumo em `chat_conversations.summary`. O resumo guarda só o que foi conversado, nunca dados do app, porque a IA passava a responder do resumo em vez de consultar.
- Testar a IA: `node` com `POST /api/assistant/messages` numa conta de teste, sempre na mesma `conversation_id`. Em conversa longa aparecem erros que mensagens soltas escondem (dizer que fez sem fazer, responder sem consultar). Para testar o resumo sem gastar muito, suba o servidor com `FORJA_LLM_CONTEXT=10000`; a resposta traz `context.prompt_tokens` e `context.compacted`.
- **Voz:** ouvir e falar rodam no navegador (`frontend/src/voice/`, workers em `frontend/src/workers/`, modo voz em `screens/dashboard/voice-mode/`). Os fonemas são feitos no servidor (`backend/server/voz/fonemas.js`), e os modelos passam pelo proxy `/ai` (`voz/arquivos.js`). Antes de mexer, leia as armadilhas em [docs/VOZ.md](docs/VOZ.md): não "corrija" o `æ`, o `y` e o `w` do eSpeak, mantenha o filtro de cache do service worker e mantenha os workers carregando a biblioteca pelo `transformers.ts` (downloads de `/ai` sem credenciais; sem isso o Safari bloqueia).
- **Sem OCR no app:** fotos e PDFs vão para a IA. O app só faz STT e TTS no aparelho.

## Frontend por dentro

Angular (componentes standalone, signals, sem Zone.js) e TypeScript estrito, no estilo MVC:

| Papel | Onde | O que tem |
|---|---|---|
| **Model** | `src/app/model/` | os tipos da API, `LifeState` (tudo o que `GET /api/state` devolve, com as contas prontas) e as listas fixas (rótulos, cores, menu) |
| **View** | `<tela>.html` e `<tela>.scss` | o desenho, sem regra |
| **Controller** | a classe em `<tela>.ts` | o que a tela mostra (`computed`) e o que cada botão faz |
| **REST** | `src/app/service/` | uma classe por assunto (`goal.service.ts` → `/api/goals`). Só elas chamam a API, sempre pelo `ApiService` ou pelo `StateService.write()` |

- **Uma pasta por tela** em `src/app/screens/`, com o nome da rota. Janelas e pedaços da tela são subpastas. O que envolve as telas (barra lateral, menu Mais, Tour, prelúdio, player, avisos) fica em `src/app/layout/`.
- **Design system próprio** em `src/app/ui/`, sem biblioteca de fora: `sigo-page-head`, `sigo-hero`, anéis, `sigo-stat`, `sigo-field`, `sigo-segment`, `sigo-switch`, `sigo-check`, `sigo-tabs`, `sigo-empty`, `sigo-icon`, gráficos, janelas. Antes de desenhar algo, procure ali. Cores e medidas são variáveis em `src/styles/_tokens.scss`; cartões, botões, campos e listas comuns também ficam em `src/styles/`. O `.scss` da tela só tem o que é dela.
- **Estado:** o `StateService` guarda o `LifeState` num signal. Uma ação chama o serviço, a API responde e o estado é buscado de novo; as telas se redesenham sozinhas. `write()` devolve `null` quando a API recusa, e o aviso já apareceu. Telas com estado que sobrevive à navegação têm um `*-store.service.ts` na pasta (Notas, Vídeos).
- **Janelas:** `modal.open(Componente, { inputs })`, `modal.confirm({ title, text, ok })` e `modal.closeAfter(serviço.salvar(...))`, que só fecha se deu certo.
- **Peça usada por mais de uma tela:** acrescente em `src/app/shared.ts`. Assim ela vai no arquivo principal e cada tela baixa um arquivo só. O `npm run build` falha se faltar.
- **Caminhos:** o app roda na raiz ou em `/prod/`. Use `BASE_PATH` e `mediaUrl()` (`core/base-path.ts`), nunca um caminho que começa com `/`. As rotas ficam depois do `#`.
- **Fora do Angular:** os workers de voz (`src/workers/`), o código de voz dividido com o companion (`src/voice/`) e o companion (`src/companion/`). O `build-extras.mjs` gera os três depois do `ng build`.
- **Idiomas (`src/app/core/i18n/`):** o código continua escrito em português. Em inglês (`localStorage['forja.lang']` ou língua do aparelho), o `Translator` troca o texto já desenhado pelo dicionário `en.dictionary.ts` ("português = inglês", uma linha por texto), que só é baixado em inglês: nós de texto e os atributos `placeholder`, `title`, `aria-label` e `alt`. Na busca, `#` é qualquer número e `{}` é qualquer texto ("Hábito criado: {} = Habit created: {}"); frases compostas com " · ", ". ", ": " são traduzidas parte por parte. A troca é por nó de texto, então monte a frase inteira num `{{ }}` só. O que a pessoa escreveu fica de fora com `translate="no"` (e `.md`, mensagens do chat e o valor de campos). Texto fora da tela (voz, área de transferência) usa `t('texto')`; datas usam `LOCALE`. **Texto novo na tela? Acrescente a linha no dicionário.** Para achar o que falta, abra o app em inglês e veja `sigoTranslator.missing` no console. Mudar de língua recarrega a página.
- **Idioma no servidor (`backend/server/lang.js`):** o app manda `x-lang: pt|en` em toda chamada; `app.js` abre o contexto da língua em cada rota e qualquer parte lê com `isEn()` ou `L('texto pt', 'text en')`. Em inglês: dados de exemplo (o seed grava em português e `seed-en.json` traduz as linhas da conta), e-mails (`mailer.js`), roteiro e abertura do dia (`agent/guia.js`), quests prontas (`quests-prontas-en.js`, na mesma ordem de `quests-prontas.js`), datas faladas (`agent/when.js` entende os dois; 12/25 é mês/dia só em inglês), cérebro sem IA (`agent/brain-local-en.js`) e fonemas `en-us` (`voz/fonemas.js`). A IA recebe as mesmas instruções em português com um bloco `EN_RULES` no topo (responder em inglês, nomes de tela em inglês). Texto novo que o servidor devolve? Use `L()` ou acrescente a linha em `seed-en.json`/`en.dictionary.ts`.
- **Service worker** (`frontend/public/sw.js`): rede primeiro, cache só como reserva sem internet. O build grava nele a versão e os arquivos do app, então cada publicação tem o seu cache e apaga o anterior.
- **Cache dos arquivos:** o que tem hash no nome (`main-*`, `styles-*`, `chunk-*`) vale um ano; páginas, `sw.js` e `voz-*.js` são conferidos a cada abertura. A regra está em `backend/server/app.js` e `infra/deploy.sh`: mudou uma, mude a outra. Com uma versão nova no ar, um app aberto que pede uma tela antiga recarrega sozinho (`app.config.ts`).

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
