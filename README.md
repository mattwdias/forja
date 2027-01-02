# Sigo

Sistema de vida, com gamificação opcional: checklist de hábitos, **assistente por chat e voz com lembretes e anexos (a IA usa as ferramentas do app e, com o OpenRouter, lê fotos e PDFs; ouvir e falar rodam no aparelho: Bem-te-vi + Paradee pt-BR, com palavra de ativação "Sigo")**, vícios, diário com emoções, **notas em Markdown**, quests (com **Gerar quest**: a IA sugere um desafio pela sua identidade e metas), **metas → planos de ação → rotina**, vision board, curadoria de vídeos com **Shorts de tempo limitado**, música de fundo, treinos, finanças (com **extrato do banco pelo print**: a IA lança tudo sem repetir), desafios, Fluir e egos. Tudo com XP, níveis, escudos, prestígio e medalhas. O núcleo (Início, Identidade, Metas, Vision board, Rotina, Hábitos, Perfil) fica sempre ligado; o resto são **módulos** que cada pessoa liga ou desliga em Perfil → Módulos. Instala no celular como app (PWA).

O backend (TypeScript, Node.js + Express) guarda tudo num **SQLite** e expõe uma **API REST** com rotas autoexplicativas. O frontend é só uma interface em cima dessa API, então um agente de IA consegue fazer tudo que você faz pelo app, com curl.

## Como o Sigo funciona

**A ideia.** Você diz quem quer ser, o Sigo transforma isso em metas, as metas viram rotina e hábitos, e cada coisa feita conta:

```
Identidade e valores ─► Metas e Vision board ─► Plano de ação ─► Rotina e Hábitos ─► XP, níveis, escudos e medalhas
                                              ▲                                   │
                                              └──── revisão da semana ◄───────────┘
```

XP, níveis, escudos e medalhas são opcionais: vêm desligados e ligam em **Perfil → Módulos → Gamificação**. Com eles, marcar um hábito dá XP; deixar o dia incompleto tira, com um teto de perda por dia. Um dia ruim não zera a sequência: só dois seguidos. Depois da meia-noite, a primeira vez que você abre o app fecha o dia anterior e faz as contas. As regras ficam no servidor, então valem igual na tela, no chat e na API.

**O que acontece quando você fala com ele:**

```
 você fala
    │   no seu aparelho
    ├─ 1. percebe que tem alguém falando (e, se você quiser, se é mesmo você)
    ├─ 2. transforma a fala em texto (Bem-te-vi em português, Moonshine em inglês)
    │   no servidor (AWS)
    ├─ 3. junta o texto com a conversa e a sua situação de hoje: metas, hábitos, rotina
    │   no PC com a placa de vídeo
    ├─ 4. o modelo (Qwen4) entende o pedido e responde, ou pede uma ferramenta
    │   no servidor (AWS)
    ├─ 5. roda a ferramenta (consultar, criar, marcar_feito), grava, soma o XP e devolve ao modelo
    ├─ 6. prepara a resposta para ser falada (texto → fonemas)
    │   no seu aparelho
    └─ 7. fala, frase por frase (Paradee, voz Alex), já ouvindo de novo
```

Por escrito é igual, sem os passos 1, 2, 6 e 7. **O áudio não sai do aparelho:** para o servidor vai só o texto. A exceção é o motor "Do navegador", nos ajustes da voz, que usa o reconhecimento do Google ou da Apple.

**Onde cada parte roda:**

| Parte | Onde | Com o quê |
|---|---|---|
| Telas, ouvir e falar | navegador do celular ou do computador | Angular; modelos de voz em WebAssembly |
| Regras, contas e dados | AWS (ou o seu computador) | Node + Express em 3 Lambdas, DynamoDB (no computador, SQLite) |
| Inteligência | PC próprio, com RTX 5060 Ti de 16 GB e 32 GB de RAM | Qwen4-35B-A3B em 3 bits no Basalt; a AWS chega nele pela Tailscale, com senha |

**Na AWS, hoje:**

[![Arquitetura do Sigo na AWS](docs/img/arquitetura-aws.svg)](docs/ARQUITETURA.md)

**Quando falta alguma coisa:**

- **PC do modelo desligado:** o Sigo avisa que está sem a IA e continua atendendo pedidos simples ("me lembra de pagar a conta amanhã às 9h", "como está meu dia"). As telas funcionam normalmente.
- **Sem internet:** o app abre, avisa e se atualiza quando a conexão volta.
- **Celular que não aguenta os modelos de voz:** ele usa a voz do próprio aparelho.
- **Fotos, PDFs e pesquisa na web** dependem do OpenRouter. Com o modelo local, ficam desligados.

Mais fundo: [as regras do app](docs/GUIA.md), [a voz](docs/VOZ.md), [a nuvem](docs/ARQUITETURA.md) e [o servidor do modelo](AGENTS.md#servidor-do-modelo-llm-local).

## Rodar

Precisa do Node.js 22.22.3 ou mais novo. Na pasta raiz:

```bash
npm install
npm start
```

Abra http://localhost:3000 e crie a conta. Em "Explorar com dados de exemplo" o app já vem cheio. No Mac, dá para fazer tudo isso com dois cliques em `Iniciar Sigo.command`: ele instala o que falta, sobe o servidor e abre o navegador.

Para conhecer as telas, use **Mais → Tour pelo app**.

Para criar a sua conta já preenchida com o vida-pessoal (identidade, metas, vision board, notas, hábitos e rotina):

```bash
cd ~/source/repos/forja
npm run migrar -- --senha 'UMA_SENHA_SUA'
npm start
```

Depois entre com `matheus@forja.local` e a senha que você escolheu. Sem `--senha`, a senha fica `forja2026`. Use aspas simples na senha se ela tiver caracteres especiais como `!`.

Se a conta já existir, acrescente `--refazer` (apaga os dados dela e preenche de novo). Para outro login:

```bash
npm run migrar -- --email voce@email.com --senha 'outra' --refazer
```

Se o `npm install` reclamar ao compilar o `better-sqlite3` (acontece com versões muito novas do Node, sem binário pronto), instale as ferramentas de compilação (`xcode-select --install` no Mac) ou use a versão LTS do Node.

| Comando | O que faz |
|---|---|
| `npm start` | Gera o frontend e sobe o servidor em http://localhost:3000 |
| `npm run start:rede` | Igual ao start, mas aberto para o celular no mesmo Wi-Fi (mostra o endereço) |
| `npm run migrar` | Cria a conta preenchida com o vida-pessoal (`--email`, `--senha`, `--refazer`) |
| `npm run dev` | Servidor reiniciando sozinho a cada mudança no backend |
| `npm run build` | Confere os tipos (backend e frontend) e gera o app web em `frontend/dist` (Angular) |
| `npm --prefix frontend start` | Só o frontend, recarregando a cada mudança, em http://localhost:4200 (com o servidor em :3000) |
| `npm run docs` | Regera `docs/API.md` a partir das rotas do código |
| `npm test` | Passa por todas as rotas da API (com o servidor rodando) |
| `npm run nuvem` | Abre o app deste computador usando o backend e os dados da AWS (em http://localhost:3100; precisa de credenciais AWS) |

| Variável | Padrão | Para quê |
|---|---|---|
| `PORT` | `3000` | Porta do servidor |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` para abrir na rede local (celular na mesma Wi-Fi) |
| `FORJA_DB` | `backend/data/forja.db` | Caminho do arquivo SQLite |
| `FORJA_AI_DIR` | `backend/data/ai` | Onde o servidor guarda os modelos de voz que baixa (uns 200 a 700 MB, conforme os aparelhos) |
| `FORJA_AI` | (desligada) | `on` liga a IA do assistente, junto com a chave abaixo. Sem isso, responde o cérebro local |
| `FORJA_LLM_KEY` | (vazia) | Chave do OpenRouter: liga a IA do assistente. Sem ela, responde o cérebro local |
| `FORJA_LLM_MODEL` | `meta/muse-glimmer-1.5` | Modelo da IA |
| `FORJA_LLM_REASONING` | `low` | Quanto a IA "pensa" antes de responder. Vai em toda chamada como `reasoning_effort`: `none`, `minimal`, `low`, `medium`, `high` ou `xhigh`, conforme o modelo (o Muse Glimmer não aceita `none`; o Qwen4 local aceita `none`, `low`, `high` e `xhigh`) |
| `FORJA_LLM_URL` | `https://openrouter.ai/api/v1` | Outro servidor de IA com API no formato OpenAI (o servidor próprio, por exemplo) |
| `FORJA_LLM_CONTEXT` | `32000` | Tokens que cabem numa mensagem para a IA (instruções, conversa e resposta). Passou disso, as mensagens antigas viram resumo |
| `FORJA_MAIL_FROM` | (vazia) | Remetente dos e-mails da conta (`Sigo <voce@dominio.com>`, verificado no Amazon SES). Vazia: sem confirmação de e-mail nem "esqueci a senha". `console` imprime os e-mails no terminal (para testar) |
| `FORJA_PUBLIC_URL` | `http://localhost:<PORT>` | Endereço do app: vai nos links dos e-mails, e a biometria só funciona nele |
| `FORJA_APP_COMPANION_URL`, `FORJA_APP_TEACHER_URL` | | Endereços dos outros apps do ecossistema, com a barra no fim. Sem endereço, o app não aparece em **… → Extensões** nem consegue entrar com a conta do Sigo |
| `FORJA_STORE` | `file` | `dynamo` guarda os dados no DynamoDB (na AWS; veja [docs/DEPLOY.md](docs/DEPLOY.md)) |
| `FORJA_TABLE` | `forja-data` | Tabela do DynamoDB (modo `dynamo`) |
| `FORJA_ORIGIN_SECRET` | (vazia) | Na AWS com CDN: só aceita chamadas que trazem este segredo no cabeçalho `X-Forja-Origin` (o CloudFront manda) |
| `FORJA_VIA_CDN` | (vazia) | `1` liga a exigência do `FORJA_ORIGIN_SECRET`. A pilha põe `1` com o CloudFront e `0` sem ele (aí o site vem direto do API Gateway) |
| `FORJA_TRUST_PROXY` | (vazia) | Quantos proxies na frente (para o IP real no limite de tentativas). Na AWS: `2` com o CloudFront, `1` sem ele |
| `FORJA_LOG` | (vazia) | `1` imprime uma linha por chamada: `[finance] POST /api/finance/entries 201 84ms` (na AWS é sempre ligado) |
| `FORJA_LLM_WEB` | (ligada) | Pesquisa na web do assistente, só pelo OpenRouter (US$ 0,001 por pesquisa, fora os tokens). `off` desliga |
| `FORJA_LLM_PDF` | `pdf-text` | Como o OpenRouter lê PDFs: `pdf-text` (grátis, só texto) ou `mistral-ocr` (pago, lê escaneados) |

As variáveis podem ficar num arquivo `.env` na raiz (`NOME=valor`, uma por linha). Ele está no `.gitignore`, então a chave não vai para o git. Veja "Ligar a IA" no [GUIA](docs/GUIA.md#ligar-a-ia).

## Pastas

```
forja/
├── Iniciar Sigo.command    dois cliques para rodar no Mac
├── AGENTS.md                para agentes de código: o mapa do sistema, da nuvem e das regras
├── .env                     chave da IA e outras variáveis (fora do git; crie se precisar)
├── shared/api.types.ts      os tipos da API, usados pelo backend e pelo frontend
├── backend/                 servidor, banco e regras, em TypeScript (o Node roda os .ts direto)
│   ├── src/server.ts        inicia o servidor no computador
│   ├── src/lambda.ts        entrada das Lambdas na AWS (o mesmo app, com resposta em streaming)
│   ├── src/config.ts        todas as variáveis de ambiente
│   ├── src/modules/         uma pasta por tela, com o nome dela: finance/ atende #/finance e /api/finance (rotas separadas das regras)
│   ├── src/http/            Express: registro das rotas e catálogo, conferência dos campos, sessão, limite de tentativas, e-mails
│   ├── src/db/              esquema, tipos das tabelas, consultas e a gravação no DynamoDB
│   ├── src/game/            as regras do jogo: XP, níveis, fechamento de dias, escudos, medalhas, egos
│   ├── src/ai/              assistente: IA, ferramentas, guia, limite de contexto, papéis (Sigo e personas) e o cérebro sem IA
│   ├── src/voice/           texto → fonemas (eSpeak NG) e os modelos de voz servidos em /ai
│   ├── src/seed/            dados de exemplo
│   ├── src/lib/             datas, datas faladas, idiomas, erros
│   ├── import/vida-pessoal/ suas notas .md, prontas para importar pelo app
│   ├── import/vida-pessoal-vision/ as 15 imagens do seu vision board
│   ├── data/                o banco forja.db (criado na primeira execução) e ai/ (modelos de voz baixados)
│   ├── scripts/docs.ts      gera docs/API.md
│   ├── scripts/nuvem.ts     o app daqui com o backend da AWS (npm run nuvem)
│   ├── scripts/migrar-vida-pessoal.ts  cria a sua conta já preenchida
│   ├── scripts/dynamo-imagens.ts  AWS, uma vez: tira os bytes das imagens da carga de cada pessoa
│   └── test/smoke.ts        passa pela API inteira
├── infra/                   AWS: forja.yml (CloudFormation), bootstrap.sh (cria tudo), deploy.sh (publica), api.ts (rotas do API Gateway)
├── .github/workflows/deploy.yml  a cada push na main: testa e publica na AWS
├── frontend/                app web em Angular e TypeScript
│   ├── src/app/screens/     uma pasta por tela, com .html, .ts e .scss
│   ├── src/app/service/     as chamadas à API REST, uma classe por assunto
│   ├── src/app/model/       tipos da API, estado da pessoa e listas fixas
│   ├── src/app/ui/          o design system: os componentes que as telas dividem
│   ├── src/app/layout/      o que envolve as telas: barra lateral, menu Mais, Tour, prelúdio, player
│   ├── src/app/core/        datas, imagens, .zip, Markdown e i18n/ (o dicionário de inglês)
│   ├── src/styles/          cores, medidas e estilos comuns
│   ├── src/voice/           ouvir e falar no aparelho (o Sigo Companion copia daqui)
│   ├── src/workers/         workers de voz (voz-ouvido, voz-fala, voz-microfone) e a rede deles
│   ├── public/              ícones, manifest, service worker e a foto de fundo padrão
│   ├── test/                testes unitários (npm run test:unit) e ui.py (o app no navegador, como uma pessoa)
│   ├── build-extras.mjs     depois do Angular: workers e a versão do service worker
│   └── dist/                o que o servidor entrega (gerado, fora do git)
└── docs/
    ├── API.md               um curl para cada uma das rotas
    ├── DETALHES.md          o que não dá para adivinhar no código, por assunto (marca, IA, backup, idiomas)
    ├── GUIA.md              como o sistema funciona: módulos, assistente, celular, XP, metas, notas, vídeos
    ├── VOZ.md               a voz no aparelho por dentro: modelos, fonemas, downloads, medições e o que falta
    ├── ARQUITETURA.md       o Sigo na AWS por dentro: desenhos, divisão das peças e as decisões de custo zero
    ├── DEPLOY.md            o Sigo na AWS: desenho, custos, como publicar e como investigar
    └── mapa-mbcplanner.md   o mapa do app que serviu de referência
```

## API para agentes, em 4 linhas

- `GET /api` devolve o catálogo de todas as rotas, com corpo de exemplo.
- `POST /api/auth/login` (ou `/register`) devolve um token: envie `Authorization: Bearer <token>`.
- `POST /api/auth/tokens` cria um token sem validade para um agente (ou em Perfil → Acesso por API).
- Toda escrita devolve `{ data, effects }`, com o XP que entrou ou saiu, as medalhas novas e se subiu de nível.

Referência completa: [docs/API.md](docs/API.md). Como tudo se encaixa: [docs/GUIA.md](docs/GUIA.md). Voz no aparelho por dentro: [docs/VOZ.md](docs/VOZ.md).

## Backup

No seu computador, o banco é o arquivo `backend/data/forja.db`: copie-o com o servidor parado. Na AWS, os dados ficam no DynamoDB ([docs/DEPLOY.md](docs/DEPLOY.md#backup)). Ou use Perfil → **Exportar tudo (.zip)**: o arquivo leva `backup.json` (o JSON de `GET /api/export`) e as notas em `.md`, por pasta. **Importar** aceita o `.zip` ou o `.json` (`POST /api/import`); numa conta nova, a tela de boas-vindas também tem "Restaurar um backup".

**Atenção:** `backend/import/vida-pessoal/` e `backend/import/vida-pessoal-vision/` contêm as suas notas e fotos pessoais. Não publique essas pastas.
