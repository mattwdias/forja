# Sigo

Sistema de vida gamificado: checklist de hábitos, **assistente por chat e voz com lembretes e anexos (a IA lê fotos e PDFs e usa as ferramentas do app; ouvir e falar rodam no aparelho: Whisper + Kokoro pt-BR, com palavra de ativação "Sigo")**, vícios, diário com emoções, **notas em Markdown**, quests (com **Gerar quest**: a IA sugere um desafio pela sua identidade e metas), **metas → planos de ação → rotina**, vision board, curadoria de vídeos com **Shorts de tempo limitado**, música de fundo, treinos, finanças (com **extrato do banco pelo print**: a IA lança tudo sem repetir), desafios, canalização e egos. Tudo com XP, níveis, escudos, prestígio e medalhas. O núcleo (Início, Checklist, Metas, Rotina, Perfil) fica sempre ligado; o resto são **módulos** que cada pessoa liga ou desliga em Perfil → Módulos. Instala no celular como app (PWA).

O backend (Node.js + Express) guarda tudo num **SQLite** e expõe uma **API REST** com rotas autoexplicativas. O frontend é só uma interface em cima dessa API, então um agente de IA consegue fazer tudo que você faz pelo app, com curl.

## Rodar

Precisa do Node.js 18 ou mais novo. Na pasta raiz:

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
| `npm run build` | Confere os tipos e gera o app web em `frontend/dist` (Angular) e o companion em `frontend/dist/companion.html` |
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
| `FORJA_LLM_KEY` | (vazia) | Chave do OpenRouter: liga a IA do assistente. Sem ela, responde o cérebro local |
| `FORJA_LLM_MODEL` | `meta/muse-glimmer-1.5` | Modelo da IA |
| `FORJA_LLM_REASONING` | `minimal` | Quanto a IA "pensa" antes de responder, no OpenRouter: `off`, `minimal`, `low`, `medium` ou `high`. O Muse Glimmer não aceita `off` |
| `FORJA_LLM_URL` | `https://openrouter.ai/api/v1` | Outro servidor de IA com API no formato OpenAI (o servidor próprio, por exemplo) |
| `FORJA_LLM_CONTEXT` | `32000` | Tokens que cabem numa mensagem para a IA (instruções, conversa e resposta). Passou disso, as mensagens antigas viram resumo |
| `FORJA_MAIL_FROM` | (vazia) | Remetente dos e-mails da conta (`Sigo <voce@dominio.com>`, verificado no Amazon SES). Vazia: sem confirmação de e-mail nem "esqueci a senha". `console` imprime os e-mails no terminal (para testar) |
| `FORJA_PUBLIC_URL` | `http://localhost:<PORT>` | Endereço do app usado nos links dos e-mails |
| `FORJA_STORE` | `file` | `dynamo` guarda os dados no DynamoDB (na AWS; veja [docs/DEPLOY.md](docs/DEPLOY.md)) |
| `FORJA_TABLE` | `forja-data` | Tabela do DynamoDB (modo `dynamo`) |
| `FORJA_ORIGIN_SECRET` | (vazia) | Na AWS com CDN: só aceita chamadas que trazem este segredo no cabeçalho `X-Forja-Origin` (o CloudFront manda) |
| `FORJA_VIA_CDN` | (vazia) | `1` liga a exigência do `FORJA_ORIGIN_SECRET`. A pilha põe `1` com o CloudFront e `0` sem ele (aí o site vem direto do API Gateway) |
| `FORJA_TRUST_PROXY` | (vazia) | Quantos proxies na frente (para o IP real no limite de tentativas). Na AWS: `2` com o CloudFront, `1` sem ele |
| `FORJA_LOG` | (vazia) | `1` imprime uma linha por chamada: `[finance] POST /api/finance/entries 201 84ms` (na AWS é sempre ligado) |
| `FORJA_LLM_PDF` | `pdf-text` | Como o OpenRouter lê PDFs: `pdf-text` (grátis, só texto) ou `mistral-ocr` (pago, lê escaneados) |

As variáveis podem ficar num arquivo `.env` na raiz (`NOME=valor`, uma por linha). Ele está no `.gitignore`, então a chave não vai para o git. Veja "Ligar a IA" no [GUIA](docs/GUIA.md#ligar-a-ia).

## Pastas

```
forja/
├── Iniciar Sigo.command    dois cliques para rodar no Mac
├── AGENTS.md                para agentes de código: rodar, testar, o que atualizar depois de mudar e regras
├── .env                     chave da IA e outras variáveis (fora do git; crie se precisar)
├── backend/                 servidor, banco e regras
│   ├── server.js            inicia o servidor
│   ├── lambda.js            entrada das Lambdas na AWS (sobe o Express e responde em streaming)
│   ├── server/app.js        Express, autenticação por token, catálogo de rotas (GET /api) e banco por requisição
│   ├── server/db.js         schema SQLite (uma tabela por recurso); modo arquivo ou dynamo
│   ├── server/store-dynamo.js  na AWS: SQLite em memória por pessoa, guardado no DynamoDB
│   ├── server/mailer.js     e-mails da conta (confirmar, esqueci a senha, trocar e-mail) pelo Amazon SES
│   ├── server/passwords.js  hash das senhas (scrypt)
│   ├── server/ratelimit.js  limite de tentativas (login, cadastro, e-mails)
│   ├── server/engine.js     regras: XP, níveis, fechamento de dias, escudos, medalhas, egos
│   ├── server/serialize.js  linhas do banco → JSON da API
│   ├── server/modules/      um arquivo por tela, com o nome dela em inglês: finance.js atende #/finance e /api/finance
│   ├── server/env.js        lê o .env da raiz (chave da IA)
│   ├── server/agent/        assistente: tools.js (ferramentas do cérebro local em JSON Schema), essenciais.js (as 3 da IA: consultar, criar, marcar_feito), guia.js (como o app funciona e a situação da pessoa), contexto.js (limite de tokens e resumo da conversa), brain-ai.js (IA via OpenRouter ou servidor próprio), brain-local.js (sem IA), personas.js (personas: modelos prontos, notas como base de conhecimento e o prompt delas), gerar-quest.js (Gerar quest), transcrever.js (Escanear: foto de página vira texto), when.js (datas faladas)
│   ├── server/voz/          fonemas.js (texto → fonemas pt-BR com eSpeak NG) e arquivos.js (baixa e serve os modelos de voz em /ai)
│   ├── server/seed.js       dados de exemplo
│   ├── server/quests-prontas.js as quests que Gerar quest sorteia sem IA
│   ├── import/vida-pessoal/ suas notas .md, prontas para importar pelo app
│   ├── import/vida-pessoal-vision/ as 15 imagens do seu vision board
│   ├── data/                o banco forja.db (criado na primeira execução) e ai/ (modelos de voz baixados)
│   ├── scripts/docs.js      gera docs/API.md
│   ├── scripts/nuvem.js     o app daqui com o backend da AWS (npm run nuvem)
│   ├── scripts/migrar-vida-pessoal.js  cria a sua conta já preenchida
│   ├── scripts/dynamo-imagens.js  AWS, uma vez: tira os bytes das imagens da carga de cada pessoa
│   └── test/                smoke.js (API)
├── infra/                   AWS: forja.yml (CloudFormation), bootstrap.sh (cria tudo), deploy.sh (publica), api.js (rotas do API Gateway)
├── .github/workflows/deploy.yml  a cada push na main: testa e publica na AWS
├── frontend/                app web em Angular e TypeScript
│   ├── src/app/screens/     uma pasta por tela, com .html, .ts e .scss
│   ├── src/app/service/     as chamadas à API REST, uma classe por assunto
│   ├── src/app/model/       tipos da API, estado da pessoa e listas fixas
│   ├── src/app/ui/          o design system: os componentes que as telas dividem
│   ├── src/app/layout/      o que envolve as telas: barra lateral, menu Mais, Tour, prelúdio, player
│   ├── src/app/core/        datas, imagens, .zip, Markdown e i18n/ (o dicionário de inglês)
│   ├── src/styles/          cores, medidas e estilos comuns
│   ├── src/voice/           ouvir e falar no aparelho, para o app e para o companion
│   ├── src/workers/         workers de voz (voz-ouvido, voz-fala, voz-microfone) e a rede deles
│   ├── src/companion/       o Sigo Companion: só login, chat e voz, em TypeScript puro
│   ├── public/              ícones, manifests (Sigo e Sigo Companion), service worker e a foto de fundo padrão
│   ├── test/                testes unitários (npm run test:unit) e ui.py (o app no navegador, como uma pessoa)
│   ├── build-extras.mjs     depois do Angular: workers, companion e a versão do service worker
│   └── dist/                o que o servidor entrega (gerado, fora do git)
└── docs/
    ├── API.md               um curl para cada uma das rotas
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
