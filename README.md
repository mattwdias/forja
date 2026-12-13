# Forja

Sistema de vida gamificado: checklist de hábitos, **assistente por chat e voz com lembretes e anexos (a IA lê fotos e PDFs e usa as ferramentas do app; ouvir e falar rodam no aparelho: Whisper + Kokoro pt-BR, com palavra de ativação "Forja")**, vícios, diário com emoções, **notas em Markdown**, quests (com **Gerar quest**: a IA sugere um desafio pela sua identidade e metas), **metas → planos de ação → rotina**, vision board, curadoria de vídeos com **Shorts de tempo limitado**, música de fundo, treinos, finanças (com **extrato do banco pelo print**: a IA lança tudo sem repetir), desafios, canalização e egos. Tudo com XP, níveis, escudos, prestígio e medalhas. O núcleo (Início, Checklist, Metas, Rotina, Perfil) fica sempre ligado; o resto são **módulos** que cada pessoa liga ou desliga em Perfil → Módulos. Instala no celular como app (PWA).

O backend (Node.js + Express) guarda tudo num **SQLite** e expõe uma **API REST** com rotas autoexplicativas. O frontend é só uma interface em cima dessa API, então um agente de IA consegue fazer tudo que você faz pelo app, com curl.

## Rodar

Precisa do Node.js 18 ou mais novo. Na pasta raiz:

```bash
npm install
npm start
```

Abra http://localhost:3000 e crie a conta. Em "Explorar com dados de exemplo" o app já vem cheio. No Mac, dá para fazer tudo isso com dois cliques em `Iniciar Forja.command`: ele instala o que falta, sobe o servidor e abre o navegador.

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
| `npm run build` | Gera `frontend/dist/index.html` a partir de `frontend/src` |
| `npm run docs` | Regera `docs/API.md` a partir das rotas do código |
| `npm test` | Passa por todas as rotas da API (com o servidor rodando) |

| Variável | Padrão | Para quê |
|---|---|---|
| `PORT` | `3000` | Porta do servidor |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` para abrir na rede local (celular na mesma Wi-Fi) |
| `FORJA_DB` | `backend/data/forja.db` | Caminho do arquivo SQLite |
| `FORJA_AI_DIR` | `backend/data/ai` | Onde o servidor guarda os modelos de voz que baixa (uns 200 a 700 MB, conforme os aparelhos) |
| `FORJA_LLM_KEY` | (vazia) | Chave do OpenRouter: liga a IA do assistente. Sem ela, responde o cérebro local |
| `FORJA_LLM_MODEL` | `qwen/qwen4-35b-a3b` | Modelo da IA |
| `FORJA_LLM_URL` | `https://openrouter.ai/api/v1` | Outro servidor de IA com API no formato OpenAI (o servidor próprio, por exemplo) |
| `FORJA_LLM_CONTEXT` | `32000` | Tokens que cabem numa mensagem para a IA (instruções, conversa e resposta). Passou disso, as mensagens antigas viram resumo |
| `FORJA_LLM_PDF` | `pdf-text` | Como o OpenRouter lê PDFs: `pdf-text` (grátis, só texto) ou `mistral-ocr` (pago, lê escaneados) |

As variáveis podem ficar num arquivo `.env` na raiz (`NOME=valor`, uma por linha). Ele está no `.gitignore`, então a chave não vai para o git. Veja "Ligar a IA" no [GUIA](docs/GUIA.md#ligar-a-ia).

## Pastas

```
forja/
├── Iniciar Forja.command    dois cliques para rodar no Mac
├── AGENTS.md                para agentes de código: rodar, testar, o que atualizar depois de mudar e regras
├── .env                     chave da IA e outras variáveis (fora do git; crie se precisar)
├── backend/                 servidor, banco e regras
│   ├── server.js            inicia o servidor
│   ├── server/app.js        Express, autenticação por token e catálogo de rotas (GET /api)
│   ├── server/db.js         schema SQLite (uma tabela por recurso)
│   ├── server/engine.js     regras: XP, níveis, fechamento de dias, escudos, medalhas, egos
│   ├── server/serialize.js  linhas do banco → JSON da API
│   ├── server/routes/       core (inclui módulos), life, more, notes, assistant (chat e lembretes), voice
│   ├── server/env.js        lê o .env da raiz (chave da IA)
│   ├── server/agent/        assistente: tools.js (ferramentas do cérebro local em JSON Schema), essenciais.js (as 3 da IA: consultar, criar, marcar_feito), guia.js (como o app funciona e a situação da pessoa), contexto.js (limite de tokens e resumo da conversa), brain-ai.js (IA via OpenRouter ou servidor próprio), brain-local.js (sem IA), gerar-quest.js (Gerar quest), when.js (datas faladas)
│   ├── server/voz/          fonemas.js (texto → fonemas pt-BR com eSpeak NG) e arquivos.js (baixa e serve os modelos de voz em /ai)
│   ├── server/seed.js       dados de exemplo
│   ├── server/quests-prontas.js as quests que Gerar quest sorteia sem IA
│   ├── import/vida-pessoal/ suas notas .md, prontas para importar pelo app
│   ├── import/vida-pessoal-vision/ as 15 imagens do seu vision board
│   ├── data/                o banco forja.db (criado na primeira execução) e ai/ (modelos de voz baixados)
│   ├── scripts/docs.js      gera docs/API.md
│   ├── scripts/migrar-vida-pessoal.js  cria a sua conta já preenchida
│   └── test/                smoke.js (API) e ui.py (navegador)
├── frontend/
│   ├── src/                 código do app web (CSS + JS, sem framework); voz.js é o modo voz
│   ├── public/              ícones, manifest, service worker do PWA, workers de voz (voz-ouvido.js, voz-fala.js) e a foto de fundo padrão (fundo-estacao.jpg)
│   ├── build.sh             junta tudo em dist/index.html
│   ├── dist/index.html      o app que o servidor entrega
│   └── offline/             a primeira versão, sem backend (localStorage)
└── docs/
    ├── API.md               um curl para cada uma das rotas
    ├── GUIA.md              como o sistema funciona: módulos, assistente, celular, XP, metas, notas, vídeos
    ├── VOZ.md               a voz no aparelho por dentro: modelos, fonemas, downloads, medições e o que falta
    └── mapa-mbcplanner.md   o mapa do app que serviu de referência
```

## API para agentes, em 4 linhas

- `GET /api` devolve o catálogo de todas as rotas, com corpo de exemplo.
- `POST /api/auth/login` (ou `/register`) devolve um token: envie `Authorization: Bearer <token>`.
- `POST /api/auth/tokens` cria um token sem validade para um agente (ou em Perfil → Acesso por API).
- Toda escrita devolve `{ data, effects }`, com o XP que entrou ou saiu, as medalhas novas e se subiu de nível.

Referência completa: [docs/API.md](docs/API.md). Como tudo se encaixa: [docs/GUIA.md](docs/GUIA.md). Voz no aparelho por dentro: [docs/VOZ.md](docs/VOZ.md).

## Backup

O banco é o arquivo `backend/data/forja.db`: copie-o com o servidor parado. Ou use Perfil → Exportar (`GET /api/export`) e Importar (`POST /api/import`).

**Atenção:** `backend/import/vida-pessoal/` e `backend/import/vida-pessoal-vision/` contêm as suas notas e fotos pessoais. Não publique essas pastas.
