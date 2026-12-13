# AGENTS.md

Guia para agentes de código (Claude Code, Codex e afins) que mexem neste repositório. Para usar a API do app, veja [docs/API.md](docs/API.md) e `GET /api`.

## O projeto

Forja é um sistema de vida gamificado: backend Node.js + Express + SQLite (`backend/`) e um app web sem framework (`frontend/`). O frontend é só uma interface sobre a API REST, então tudo o que o app faz também dá para fazer por curl. Visão geral: [README.md](README.md). Como as partes se encaixam: [docs/GUIA.md](docs/GUIA.md). A voz no aparelho por dentro: [docs/VOZ.md](docs/VOZ.md).

Textos do app, docs e mensagens de commit são em português do Brasil. Nomes de rotas, campos JSON e códigos de erro são em inglês.

## Rodar e testar

```bash
npm install
npm start                     # gera o frontend e sobe em http://localhost:3000
npm test                      # smoke da API contra o servidor em :3000
```

- Para testar sem mexer nos dados reais, suba outro servidor com banco próprio: `cd backend && PORT=3077 FORJA_DB=/caminho/teste.db node server.js`, e rode `node test/smoke.js http://127.0.0.1:3077`. Use `POST /api/demo` numa conta de teste para ter dados de exemplo.
- `FORJA_LLM_KEY=` (vazia) desliga a IA nesse servidor. O smoke funciona com ou sem IA: com ela ligada, só confere que o assistente responde, e cada mensagem custa uma chamada ao OpenRouter.
- `backend/test/ui.py` (Playwright) passa por todas as telas: `python3 backend/test/ui.py <url> <pasta-de-prints>`.
- Ao parar um servidor de teste, mate só o PID da porta que você subiu (`lsof -tiTCP:3077 -sTCP:LISTEN`), nunca `node` em geral.

## Depois de mudar

| Mudou | Faça |
|---|---|
| `frontend/src/*` ou `frontend/public/*` | `bash frontend/build.sh` (o `frontend/dist/` vai para o git) |
| uma rota (caminho, resumo, corpo de exemplo) | `npm run docs` para regerar `docs/API.md` |
| comportamento que a pessoa vê | atualizar `docs/GUIA.md` (e `docs/VOZ.md`, se for voz) |
| arquivo novo ou variável de ambiente | atualizar a árvore de pastas e a tabela de variáveis no `README.md` |

## Como o código é organizado

- **Rotas** se registram com `route(método, caminho, meta, handler)` (`backend/server/app.js`). O `meta` vira o catálogo de `GET /api` e o `docs/API.md`, então escreva `summary` e `body` de exemplo. Handlers síncronos rodam numa transação. Os que esperam rede usam `async: true` e abrem as próprias transações.
- Escritas devolvem `{ data, effects }`. O XP passa pelo `ctx` (`E.ctxFor(u)`) e pelas regras de `engine.js`.
- **Assistente:** as ferramentas ficam em `backend/server/agent/tools.js` (JSON Schema, filtradas pelos módulos ligados). `brain-ai.js` manda a conversa e as ferramentas para um modelo com API no formato OpenAI (hoje Qwen4 35B-A3B pelo OpenRouter) e cai para `brain-local.js` (regex, sem IA) se der erro. Ferramenta nova entra em `tools.js` e serve aos dois cérebros e a `POST /api/assistant/tools/:nome`.
- **A IA controla o app inteiro** pela ferramenta `call_api` (`agent/api-tool.js`), que chama a própria API com o token da pessoa. As rotas vêm do catálogo, então **toda rota nova fica disponível para a IA (e para a voz) sem fazer mais nada**. Por isso, escreva um `summary` claro e um `body` de exemplo completo, porque é com eles que a IA monta a chamada. Rotas que a IA não pode usar ficam em `BLOCKED_TAGS` e `BLOCKED`. Apagar e ações irreversíveis passam pela confirmação do servidor (`CONFIRM`), que só aceita o sim numa mensagem seguinte da pessoa.
- Testar a IA: `node` com `POST /api/assistant/messages` numa conta de teste, sempre na mesma `conversation_id`. Em conversa longa aparece o erro de a IA dizer que fez sem fazer, que não aparece em mensagens soltas.
- **Voz:** ouvir e falar rodam no navegador (`frontend/src/voz.js`, workers `frontend/public/voz-ouvido.js` e `voz-fala.js`). Os fonemas são feitos no servidor (`backend/server/voz/fonemas.js`), e os modelos passam pelo proxy `/ai` (`voz/arquivos.js`). Antes de mexer, leia as armadilhas em [docs/VOZ.md](docs/VOZ.md): não "corrija" o `æ`, o `y` e o `w` do eSpeak, e mantenha o filtro de cache do service worker.
- **Sem OCR no app:** fotos e PDFs vão para a IA. O app só faz STT e TTS no aparelho.

## Regras

- **Segredos:** a chave da IA fica em `.env` na raiz (no `.gitignore`), lida por `backend/server/env.js`. Nunca coloque chave em código, docs, testes ou commit.
- **Dados pessoais:** `backend/import/vida-pessoal/` e `backend/import/vida-pessoal-vision/` têm notas e fotos pessoais. Ficam fora do git, e não publique nem mande para serviços de fora. `backend/data/` (banco e modelos baixados) também fica fora do git.
- Notas com a tag `privada` não podem aparecer em buscas do assistente. Mantenha o filtro `PUBLIC_NOTES` em `tools.js`.
- O eSpeak NG (`@echogarden/espeak-ng-emscripten`) é GPL-3 e roda só no servidor. Não o mande para o navegador.
- Trabalhe numa branch e abra PR para `main`. Não faça commit direto na `main`.
