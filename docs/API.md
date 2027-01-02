# Sigo API

API REST do Sigo. Tudo que o app faz passa por aqui, então um agente de IA consegue usar o sistema inteiro com curl.

- **Base:** `http://localhost:3000` (ou o endereço onde o servidor roda)
- **Catálogo vivo:** `GET /api` devolve todas as rotas com corpo de exemplo, em JSON. É o melhor ponto de partida para um agente.
- **Formato:** JSON em snake_case. Dias em `YYYY-MM-DD` no fuso do usuário; horários em `HH:MM`.
- **Respostas:** `GET` devolve o recurso direto. `POST`, `PUT`, `PATCH` e `DELETE` devolvem `{ "data": …, "effects": … }`. Em `effects` vem o XP que entrou ou saiu (`xp_events`, `xp_delta`), medalhas novas (`new_badges`), nível atual e `level_up`.
- **Erros:** `{ "error": { "code", "message" } }` com o status certo: 400 validação, 401 token, 404 não encontrado, 409 conflito.
- **Regras de XP:** ficam no servidor (`GET /api/rules`). Marcar um hábito pelo agente dá o mesmo XP que pelo app.

## Começando em 30 segundos

```bash
BASE=http://localhost:3000

# 1. criar conta (ou /api/auth/login se já tiver) e guardar o token
TOKEN=$(curl -s -X POST $BASE/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@email.com","password":"minhasenha","name":"Matheus"}' | jq -r .token)

# 2. (opcional) carregar 34 dias de dados de exemplo
curl -s -X POST $BASE/api/demo -H "Authorization: Bearer $TOKEN"

# 3. ver o resumo de hoje
curl -s $BASE/api/dashboard -H "Authorization: Bearer $TOKEN" | jq
```

### Token para um agente

O token de login vale 30 dias. Para um agente, crie um token **sem validade** e revogue quando quiser:

```bash
curl -s -X POST $BASE/api/auth/tokens -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"name":"meu-agente"}' | jq -r .data.token
```

Também é aceito o cabeçalho `X-API-Key: <token>` no lugar de `Authorization: Bearer`.

### O fluxo metas → planos → rotina

```bash
# meta com plano de ação (os 6 campos)
GOAL=$(curl -s -X POST $BASE/api/goals -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Correr uma meia maratona","area":"health","target_date":"2027-06-30","metric_unit":"km","metric_start":5,"metric_target":21,"metric_current":5,"if_then_plan":"Se chover, faço esteira"}' | jq -r .data.id)

# ação do plano
ACTION=$(curl -s -X POST $BASE/api/goals/$GOAL/actions -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Treinar 3x por semana","due_day":"2027-01-15"}' | jq -r .data.id)

# a ação vira bloco na rotina (ter e qui, 19h-20h)
curl -s -X POST $BASE/api/goals/$GOAL/actions/$ACTION/schedule -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"weekdays":[2,4],"start":"19:00","end":"20:00","category":"exercise"}'

# e um hábito que sustenta a meta entra no checklist
curl -s -X POST $BASE/api/goals/$GOAL/habits -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"label":"Correr 30 min","frequency":"weekdays","weekdays":[1,3,5]}'
```

---

## Descoberta

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/rules` | Quanto XP cada ação dá ou tira, teto diário, escudos e prestígio. *(sem token)* |
| `GET` | `/api/catalog` | Listas fixas: desafios, ações do Fluir, categorias de finanças, quests e rotina, áreas da vida, medalhas. *(sem token)* |
| `GET` | `/api` | Catálogo de todas as rotas da API, com corpo de exemplo. Comece por aqui. *(sem token)* |
| `GET` | `/api/health` | Verifica se o servidor está no ar. *(sem token)* |

**GET /api/rules** — Quanto XP cada ação dá ou tira, teto diário, escudos e prestígio.

```bash
curl -s "$BASE/api/rules"
```

**GET /api/catalog** — Listas fixas: desafios, ações do Fluir, categorias de finanças, quests e rotina, áreas da vida, medalhas.

```bash
curl -s "$BASE/api/catalog"
```

**GET /api** — Catálogo de todas as rotas da API, com corpo de exemplo. Comece por aqui.

```bash
curl -s "$BASE/api"
```

**GET /api/health** — Verifica se o servidor está no ar.

```bash
curl -s "$BASE/api/health"
```

## Autenticação

| Método | Rota | O que faz |
|---|---|---|
| `POST` | `/api/auth/verify-email` | Confirma o e-mail do cadastro com o token do link recebido por e-mail e já devolve um token de sessão. *(sem token)* |
| `POST` | `/api/auth/resend-verification` | Reenvia o e-mail de confirmação do cadastro. Sempre responde igual, exista a conta ou não. *(sem token)* |
| `POST` | `/api/auth/forgot-password` | Manda por e-mail um link para redefinir a senha. Sempre responde igual, exista a conta ou não. *(sem token)* |
| `POST` | `/api/auth/reset-password` | Define a nova senha com o token do link recebido por e-mail. Encerra as sessões abertas e já devolve uma sessão nova. *(sem token)* |
| `POST` | `/api/auth/email` | Pede a troca do e-mail da conta (pede a senha). Manda um link para o endereço novo; o e-mail só muda quando a pessoa confirma. Em servidor sem e-mail, troca na hora. |
| `POST` | `/api/auth/email/confirm` | Confirma o e-mail novo com o token do link recebido no endereço novo. *(sem token)* |
| `POST` | `/api/auth/register` | Cria uma conta. Com e-mail ligado no servidor, manda um link de confirmação e não devolve token (verification_required: true); sem e-mail, devolve o token de sessão (30 dias). *(sem token)* |
| `POST` | `/api/auth/login` | Troca email e senha por um token de sessão (30 dias). Envie o token como "Authorization: Bearer <token>". Conta com e-mail ainda não confirmado recebe 403 email_not_verified. *(sem token)* |
| `POST` | `/api/auth/logout` | Invalida o token usado nesta requisição. |
| `POST` | `/api/auth/password` | Troca a senha (pede a atual). Os outros tokens de sessão continuam válidos. |
| `GET` | `/api/auth/me` | Quem é o dono do token, e de que tipo é o token. |
| `POST` | `/api/auth/tokens` | Cria um token de API sem validade, para um agente de IA ou script. O valor só aparece nesta resposta. |
| `GET` | `/api/auth/tokens` | Lista os tokens ativos (sem o valor). |
| `DELETE` | `/api/auth/tokens/:id` | Revoga um token. |
| `POST` | `/api/auth/passkeys/login/options` | Começa a entrada com biometria: devolve o desafio que o aparelho assina. Vale 5 minutos e uma vez só. *(sem token)* |
| `POST` | `/api/auth/passkeys/login` | Entra com a biometria: confere a assinatura do aparelho e devolve um token de sessão (30 dias), como o login com senha. *(sem token)* |
| `GET` | `/api/auth/passkeys` | Aparelhos em que a pessoa entra com biometria. |
| `POST` | `/api/auth/passkeys/options` | Começa o cadastro da biometria deste aparelho (pede a senha). Só em sessão de login: token de API não cadastra. |
| `POST` | `/api/auth/passkeys` | Guarda a biometria que o aparelho acabou de criar: só a chave pública, que não serve para entrar. |
| `DELETE` | `/api/auth/passkeys/:id` | Remove a biometria de um aparelho: ele volta a pedir a senha. |
| `POST` | `/api/auth/apps/code` | Leva a conta para outro app do ecossistema (GET /api/extensions): devolve o endereço dele com um código de uso único, que vale 2 minutos. challenge é o SHA-256, em base64url, do segredo que o app guardou. Só em sessão de login. |
| `POST` | `/api/auth/apps/token` | O app troca o código e o segredo dele pela conta: user (id, nome e e-mail) e, se ele usa a API do Sigo, session com um token de 30 dias que só alcança as rotas dele. *(sem token)* |

**POST /api/auth/verify-email** — Confirma o e-mail do cadastro com o token do link recebido por e-mail e já devolve um token de sessão.

```bash
curl -s -X POST "$BASE/api/auth/verify-email" \
  -H 'Content-Type: application/json' \
  -d '{"token":"token-do-link"}'
```

**POST /api/auth/resend-verification** — Reenvia o e-mail de confirmação do cadastro. Sempre responde igual, exista a conta ou não.

```bash
curl -s -X POST "$BASE/api/auth/resend-verification" \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@email.com"}'
```

**POST /api/auth/forgot-password** — Manda por e-mail um link para redefinir a senha. Sempre responde igual, exista a conta ou não.

```bash
curl -s -X POST "$BASE/api/auth/forgot-password" \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@email.com"}'
```

**POST /api/auth/reset-password** — Define a nova senha com o token do link recebido por e-mail. Encerra as sessões abertas e já devolve uma sessão nova.

```bash
curl -s -X POST "$BASE/api/auth/reset-password" \
  -H 'Content-Type: application/json' \
  -d '{"token":"token-do-link","password":"senhanova"}'
```

**POST /api/auth/email** — Pede a troca do e-mail da conta (pede a senha). Manda um link para o endereço novo; o e-mail só muda quando a pessoa confirma. Em servidor sem e-mail, troca na hora.

```bash
curl -s -X POST "$BASE/api/auth/email" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"new_email":"novo@email.com","password":"senhaatual"}'
```

**POST /api/auth/email/confirm** — Confirma o e-mail novo com o token do link recebido no endereço novo.

```bash
curl -s -X POST "$BASE/api/auth/email/confirm" \
  -H 'Content-Type: application/json' \
  -d '{"token":"token-do-link"}'
```

**POST /api/auth/register** — Cria uma conta. Com e-mail ligado no servidor, manda um link de confirmação e não devolve token (verification_required: true); sem e-mail, devolve o token de sessão (30 dias).

```bash
curl -s -X POST "$BASE/api/auth/register" \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@email.com","password":"minhasenha","name":"Matheus","timezone":"America/Sao_Paulo"}'
```

**POST /api/auth/login** — Troca email e senha por um token de sessão (30 dias). Envie o token como "Authorization: Bearer <token>". Conta com e-mail ainda não confirmado recebe 403 email_not_verified.

```bash
curl -s -X POST "$BASE/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@email.com","password":"minhasenha"}'
```

**POST /api/auth/logout** — Invalida o token usado nesta requisição.

```bash
curl -s -X POST "$BASE/api/auth/logout" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/auth/password** — Troca a senha (pede a atual). Os outros tokens de sessão continuam válidos.

```bash
curl -s -X POST "$BASE/api/auth/password" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"current_password":"senhaatual","new_password":"senhanova"}'
```

**GET /api/auth/me** — Quem é o dono do token, e de que tipo é o token.

```bash
curl -s "$BASE/api/auth/me" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/auth/tokens** — Cria um token de API sem validade, para um agente de IA ou script. O valor só aparece nesta resposta.

```bash
curl -s -X POST "$BASE/api/auth/tokens" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"meu-agente"}'
```

**GET /api/auth/tokens** — Lista os tokens ativos (sem o valor).

```bash
curl -s "$BASE/api/auth/tokens" \
  -H "Authorization: Bearer $TOKEN"
```

**DELETE /api/auth/tokens/:id** — Revoga um token.

```bash
curl -s -X DELETE "$BASE/api/auth/tokens/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/auth/passkeys/login/options** — Começa a entrada com biometria: devolve o desafio que o aparelho assina. Vale 5 minutos e uma vez só.

```bash
curl -s -X POST "$BASE/api/auth/passkeys/login/options"
```

**POST /api/auth/passkeys/login** — Entra com a biometria: confere a assinatura do aparelho e devolve um token de sessão (30 dias), como o login com senha.

```bash
curl -s -X POST "$BASE/api/auth/passkeys/login" \
  -H 'Content-Type: application/json' \
  -d '{"passkey_id":"id da passkey em base64url","client_data":"clientDataJSON em base64url","authenticator_data":"authenticatorData em base64url","signature":"assinatura em base64url"}'
```

**GET /api/auth/passkeys** — Aparelhos em que a pessoa entra com biometria.

```bash
curl -s "$BASE/api/auth/passkeys" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/auth/passkeys/options** — Começa o cadastro da biometria deste aparelho (pede a senha). Só em sessão de login: token de API não cadastra.

```bash
curl -s -X POST "$BASE/api/auth/passkeys/options" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"password":"senhaatual"}'
```

**POST /api/auth/passkeys** — Guarda a biometria que o aparelho acabou de criar: só a chave pública, que não serve para entrar.

```bash
curl -s -X POST "$BASE/api/auth/passkeys" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"passkey_id":"id da passkey em base64url","public_key":"chave pública (SPKI) em base64url","client_data":"clientDataJSON em base64url","authenticator_data":"authenticatorData em base64url","name":"iPhone"}'
```

**DELETE /api/auth/passkeys/:id** — Remove a biometria de um aparelho: ele volta a pedir a senha.

```bash
curl -s -X DELETE "$BASE/api/auth/passkeys/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/auth/apps/code** — Leva a conta para outro app do ecossistema (GET /api/extensions): devolve o endereço dele com um código de uso único, que vale 2 minutos. challenge é o SHA-256, em base64url, do segredo que o app guardou. Só em sessão de login.

```bash
curl -s -X POST "$BASE/api/auth/apps/code" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"app":"companion","challenge":"SHA-256 do segredo, em base64url","state":"texto que o app sorteou e confere na volta"}'
```

**POST /api/auth/apps/token** — O app troca o código e o segredo dele pela conta: user (id, nome e e-mail) e, se ele usa a API do Sigo, session com um token de 30 dias que só alcança as rotas dele.

```bash
curl -s -X POST "$BASE/api/auth/apps/token" \
  -H 'Content-Type: application/json' \
  -d '{"app":"companion","code":"o código que veio no endereço","verifier":"o segredo que o app guardou"}'
```

## Perfil e configurações

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/profile` | Nome, email e todas as configurações (fuso, cor, fundo, sons, egos). |
| `PATCH` | `/api/profile` | Altera nome e configurações. Mande só os campos que mudam. city é a cidade da pessoa (usada em Gerar quest, para eventos). gamification mostra XP, nível, medalhas, combo e escudos no app; desligada (o padrão), os ganhos contam por trás e nada é descontado. language é a língua do app (pt ou en), que vale em todo aparelho. |
| `PUT` | `/api/profile/avatar` | Envia a foto de perfil (imagem em base64). |
| `DELETE` | `/api/profile/avatar` | Remove a foto de perfil. |
| `PUT` | `/api/profile/background` | Envia a foto de fundo do app (imagem em base64). |
| `DELETE` | `/api/profile/background` | Remove a foto de fundo do app. |
| `POST` | `/api/profile/tips-seen` | Marca que o tour de dicas de uma tela já foi visto. |

**GET /api/profile** — Nome, email e todas as configurações (fuso, cor, fundo, sons, egos).

```bash
curl -s "$BASE/api/profile" \
  -H "Authorization: Bearer $TOKEN"
```

**PATCH /api/profile** — Altera nome e configurações. Mande só os campos que mudam. city é a cidade da pessoa (usada em Gerar quest, para eventos). gamification mostra XP, nível, medalhas, combo e escudos no app; desligada (o padrão), os ganhos contam por trás e nada é descontado. language é a língua do app (pt ou en), que vale em todo aparelho.

```bash
curl -s -X PATCH "$BASE/api/profile" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Matheus","timezone":"America/Sao_Paulo","city":"São Paulo","accent_color":"#38bdf8","background_preset":"aurora","background_dim":0.6,"sounds_enabled":true,"paper_diary":false,"notifications":true,"gamification":true,"language":"pt"}'
```

**PUT /api/profile/avatar** — Envia a foto de perfil (imagem em base64).

```bash
curl -s -X PUT "$BASE/api/profile/avatar" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"data_url":"data:image/jpeg;base64,/9j/4AAQ..."}'
```

**DELETE /api/profile/avatar** — Remove a foto de perfil.

```bash
curl -s -X DELETE "$BASE/api/profile/avatar" \
  -H "Authorization: Bearer $TOKEN"
```

**PUT /api/profile/background** — Envia a foto de fundo do app (imagem em base64).

```bash
curl -s -X PUT "$BASE/api/profile/background" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"data_url":"data:image/jpeg;base64,/9j/4AAQ..."}'
```

**DELETE /api/profile/background** — Remove a foto de fundo do app.

```bash
curl -s -X DELETE "$BASE/api/profile/background" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/profile/tips-seen** — Marca que o tour de dicas de uma tela já foi visto.

```bash
curl -s -X POST "$BASE/api/profile/tips-seen" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"screen":"checklist"}'
```

## Módulos

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/modules` | Módulos do app: núcleo (core, sempre ligado) e extensões que podem ser desligadas. Desligar só esconde do app e pausa as regras do módulo; os dados ficam guardados e as rotas da API continuam respondendo. |
| `PATCH` | `/api/modules` | Liga e desliga extensões. Mande "modules" com {id: true|false} ou "preset" (essential, balanced, complete). Módulos do núcleo são ignorados. |
| `PUT` | `/api/modules/:id` | Liga ou desliga um módulo só. |
| `GET` | `/api/extensions` | Extensões: os outros apps do ecossistema (cada um com endereço próprio e o mesmo login), e quais a pessoa adicionou ao menu do Sigo. |
| `PUT` | `/api/extensions/:id` | Adiciona um app ao menu do Sigo ou tira. Tirar não apaga nada: o app e os dados dele continuam no endereço próprio. |

**GET /api/modules** — Módulos do app: núcleo (core, sempre ligado) e extensões que podem ser desligadas. Desligar só esconde do app e pausa as regras do módulo; os dados ficam guardados e as rotas da API continuam respondendo.

```bash
curl -s "$BASE/api/modules" \
  -H "Authorization: Bearer $TOKEN"
```

**PATCH /api/modules** — Liga e desliga extensões. Mande "modules" com {id: true|false} ou "preset" (essential, balanced, complete). Módulos do núcleo são ignorados.

```bash
curl -s -X PATCH "$BASE/api/modules" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"modules":{"challenges":false,"finance":true}}'
```

**PUT /api/modules/:id** — Liga ou desliga um módulo só.

```bash
curl -s -X PUT "$BASE/api/modules/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"enabled":false}'
```

**GET /api/extensions** — Extensões: os outros apps do ecossistema (cada um com endereço próprio e o mesmo login), e quais a pessoa adicionou ao menu do Sigo.

```bash
curl -s "$BASE/api/extensions" \
  -H "Authorization: Bearer $TOKEN"
```

**PUT /api/extensions/:id** — Adiciona um app ao menu do Sigo ou tira. Tirar não apaga nada: o app e os dados dele continuam no endereço próprio.

```bash
curl -s -X PUT "$BASE/api/extensions/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"added":true}'
```

## Painel e estado

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/state` | Tudo de uma vez (menos vídeos). É o que o app web carrega; para agentes, prefira as rotas específicas. |
| `GET` | `/api/dashboard` | Resumo de hoje: XP, checklist, sequência, vício em foco, egos, diário, quests, metas e rotina. A melhor primeira chamada para um agente. |

**GET /api/state** — Tudo de uma vez (menos vídeos). É o que o app web carrega; para agentes, prefira as rotas específicas.

```bash
curl -s "$BASE/api/state" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/dashboard** — Resumo de hoje: XP, checklist, sequência, vício em foco, egos, diário, quests, metas e rotina. A melhor primeira chamada para um agente.

```bash
curl -s "$BASE/api/dashboard" \
  -H "Authorization: Bearer $TOKEN"
```

## XP, nível e medalhas

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/progress` | Nível, XP, faixa, prestígio, sequência e escudos. |
| `POST` | `/api/progress/prestige` | Faz prestígio (só no nível 30): volta ao nível 1 com uma estrela. Irreversível. |
| `GET` | `/api/xp/events` | Histórico de XP, do mais novo para o mais velho. |
| `GET` | `/api/badges` | Todas as medalhas, com as conquistadas marcadas. |
| `GET` | `/api/stats` | Estatísticas gerais usadas pelas medalhas. |

**GET /api/progress** — Nível, XP, faixa, prestígio, sequência e escudos.

```bash
curl -s "$BASE/api/progress" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/progress/prestige** — Faz prestígio (só no nível 30): volta ao nível 1 com uma estrela. Irreversível.

```bash
curl -s -X POST "$BASE/api/progress/prestige" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/xp/events** — Histórico de XP, do mais novo para o mais velho.

- `day`: YYYY-MM-DD (opcional)
- `limit`: padrão 50, máx. 1000

```bash
curl -s "$BASE/api/xp/events" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/badges** — Todas as medalhas, com as conquistadas marcadas.

```bash
curl -s "$BASE/api/badges" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/stats** — Estatísticas gerais usadas pelas medalhas.

```bash
curl -s "$BASE/api/stats" \
  -H "Authorization: Bearer $TOKEN"
```

## Hábitos

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/habits` | Lista os hábitos ativos. Use ?include_archived=true para ver os arquivados. |
| `POST` | `/api/habits` | Cria um hábito. frequency: daily, times_per_week (com times_per_week: 3), weekdays (com weekdays: [1,3,5], 0 = domingo), every_n_days (com every_n_days: 2), once ou on_date (com on_date). type: check (padrão, só marcar), number ou minutes (com goal e unit). |
| `GET` | `/api/habits/:id` | Um hábito, com o histórico dos últimos 30 dias. |
| `PATCH` | `/api/habits/:id` | Edita um hábito. Mande só os campos que mudam. |
| `DELETE` | `/api/habits/:id` | Arquiva o hábito (sai do checklist; o XP ganho continua). |

**GET /api/habits** — Lista os hábitos ativos. Use ?include_archived=true para ver os arquivados.

- `include_archived`: true|false

```bash
curl -s "$BASE/api/habits" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/habits** — Cria um hábito. frequency: daily, times_per_week (com times_per_week: 3), weekdays (com weekdays: [1,3,5], 0 = domingo), every_n_days (com every_n_days: 2), once ou on_date (com on_date). type: check (padrão, só marcar), number ou minutes (com goal e unit).

```bash
curl -s -X POST "$BASE/api/habits" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"label":"Ler","frequency":"daily","type":"number","goal":20,"unit":"páginas","due_time":"22:00"}'
```

**GET /api/habits/:id** — Um hábito, com o histórico dos últimos 30 dias.

```bash
curl -s "$BASE/api/habits/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**PATCH /api/habits/:id** — Edita um hábito. Mande só os campos que mudam.

```bash
curl -s -X PATCH "$BASE/api/habits/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"label":"Ler 30 páginas","goal":30}'
```

**DELETE /api/habits/:id** — Arquiva o hábito (sai do checklist; o XP ganho continua).

```bash
curl -s -X DELETE "$BASE/api/habits/ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Checklist do dia

| Método | Rota | O que faz |
|---|---|---|
| `POST` | `/api/habits/:id/check` | Marca o hábito como feito hoje (+5 XP; completar o dia dá +10 de combo). Para number/minutes, mande "value" (sem value = bate a meta). |
| `POST` | `/api/habits/:id/uncheck` | Desmarca o hábito hoje (devolve só o XP que ele deu). |
| `POST` | `/api/habits/:id/increment` | Soma (ou subtrai, se negativo) ao valor de hoje de um hábito number/minutes. |
| `GET` | `/api/checklist` | Checklist de um dia: o que vence, o que já foi feito, hábitos semanais, combo e sequência. Padrão: hoje. |

**POST /api/habits/:id/check** — Marca o hábito como feito hoje (+5 XP; completar o dia dá +10 de combo). Para number/minutes, mande "value" (sem value = bate a meta).

```bash
curl -s -X POST "$BASE/api/habits/ID/check" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"value":20}'
```

**POST /api/habits/:id/uncheck** — Desmarca o hábito hoje (devolve só o XP que ele deu).

```bash
curl -s -X POST "$BASE/api/habits/ID/uncheck" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/habits/:id/increment** — Soma (ou subtrai, se negativo) ao valor de hoje de um hábito number/minutes.

```bash
curl -s -X POST "$BASE/api/habits/ID/increment" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"amount":5}'
```

**GET /api/checklist** — Checklist de um dia: o que vence, o que já foi feito, hábitos semanais, combo e sequência. Padrão: hoje.

- `day`: YYYY-MM-DD (opcional)

```bash
curl -s "$BASE/api/checklist" \
  -H "Authorization: Bearer $TOKEN"
```

## Diário

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/diary` | Entradas do diário. Filtre por mês ou ano. |
| `GET` | `/api/diary/:day` | A entrada de um dia. |
| `PUT` | `/api/diary/:day` | Escreve ou reescreve a entrada de um dia (até 3 dias atrás). Só a entrada nova de hoje dá +10 XP. emotions usa os nomes de settings.emotions. |
| `PUT` | `/api/diary-emotions` | Define as listas de emoções dos três grupos: quero cultivar, observar e reduzir. |

**GET /api/diary** — Entradas do diário. Filtre por mês ou ano.

- `month`: YYYY-MM (opcional)
- `year`: YYYY (opcional)

```bash
curl -s "$BASE/api/diary" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/diary/:day** — A entrada de um dia.

```bash
curl -s "$BASE/api/diary/2026-12-12" \
  -H "Authorization: Bearer $TOKEN"
```

**PUT /api/diary/:day** — Escreve ou reescreve a entrada de um dia (até 3 dias atrás). Só a entrada nova de hoje dá +10 XP. emotions usa os nomes de settings.emotions.

```bash
curl -s -X PUT "$BASE/api/diary/2026-12-12" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"text":"Hoje foi um dia bom…","gratitude":["Saúde","Família","Café"],"milestone":"Corri 5 km sem parar","emotions":["Calma","Foco"]}'
```

**PUT /api/diary-emotions** — Define as listas de emoções dos três grupos: quero cultivar, observar e reduzir.

```bash
curl -s -X PUT "$BASE/api/diary-emotions" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"cultivate":["Calma","Gratidão"],"observe":["Ansiedade"],"reduce":["Raiva"]}'
```

## Quests

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/quests` | Lista quests. status: active (padrão), completed, abandoned ou all. |
| `POST` | `/api/quests` | Cria uma quest (desafio fora da zona de conforto). XP por dificuldade: easy 10, normal 20, hard 40, legendary 100. category (opcional): social, coragem, corpo, mente, aventura, gentileza, responsa, evento. |
| `POST` | `/api/quests/generate` | Sugere uma quest nova, como rascunho (não salva). Com a IA ligada, ela escreve a partir da identidade, das metas, da cidade do Perfil e das últimas quests; sem IA, ou se ela falhar, sorteia uma das quests prontas (aí vem "ai_error"). A dificuldade sobe quando você vem concluindo e desce quando abandona; mande "difficulty" para escolher. category: social, coragem, corpo, mente, aventura, gentileza, responsa, evento (sem ela, sorteia uma diferente das últimas quests e de avoid_categories). exclude: títulos já sugeridos, para não repetir. Para aceitar, mande o rascunho para POST /api/quests. "source" diz de onde veio: ai ou local. |
| `GET` | `/api/quests/:id` | Uma quest. |
| `PATCH` | `/api/quests/:id` | Edita título, detalhe, dificuldade, categoria, repetição, passos ou prazo. |
| `POST` | `/api/quests/:id/steps/:index/toggle` | Marca ou desmarca um passo da quest (índice começa em 0). |
| `POST` | `/api/quests/:id/complete` | Conclui a quest e ganha o XP da dificuldade. Quests que repetem criam a próxima rodada. |
| `POST` | `/api/quests/:id/abandon` | Abandona a quest (−10 XP). |
| `DELETE` | `/api/quests/:id` | Apaga a quest. Se estiver ativa, conta como abandono (−10 XP). |

**GET /api/quests** — Lista quests. status: active (padrão), completed, abandoned ou all.

- `status`: active|completed|abandoned|all

```bash
curl -s "$BASE/api/quests" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/quests** — Cria uma quest (desafio fora da zona de conforto). XP por dificuldade: easy 10, normal 20, hard 40, legendary 100. category (opcional): social, coragem, corpo, mente, aventura, gentileza, responsa, evento.

```bash
curl -s -X POST "$BASE/api/quests" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Puxar assunto com um estranho","detail":"Na academia","difficulty":"normal","category":"social","repeat":"once","steps":["Escolher o lugar","Ir sozinho"],"due_day":"2026-12-31"}'
```

**POST /api/quests/generate** — Sugere uma quest nova, como rascunho (não salva). Com a IA ligada, ela escreve a partir da identidade, das metas, da cidade do Perfil e das últimas quests; sem IA, ou se ela falhar, sorteia uma das quests prontas (aí vem "ai_error"). A dificuldade sobe quando você vem concluindo e desce quando abandona; mande "difficulty" para escolher. category: social, coragem, corpo, mente, aventura, gentileza, responsa, evento (sem ela, sorteia uma diferente das últimas quests e de avoid_categories). exclude: títulos já sugeridos, para não repetir. Para aceitar, mande o rascunho para POST /api/quests. "source" diz de onde veio: ai ou local.

```bash
curl -s -X POST "$BASE/api/quests/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"category":"social","exclude":["Puxar conversa com um desconhecido"],"avoid_categories":["coragem"]}'
```

**GET /api/quests/:id** — Uma quest.

```bash
curl -s "$BASE/api/quests/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**PATCH /api/quests/:id** — Edita título, detalhe, dificuldade, categoria, repetição, passos ou prazo.

```bash
curl -s -X PATCH "$BASE/api/quests/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Novo título","steps":[{"title":"Passo 1","done":true}]}'
```

**POST /api/quests/:id/steps/:index/toggle** — Marca ou desmarca um passo da quest (índice começa em 0).

```bash
curl -s -X POST "$BASE/api/quests/ID/steps/0/toggle" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/quests/:id/complete** — Conclui a quest e ganha o XP da dificuldade. Quests que repetem criam a próxima rodada.

```bash
curl -s -X POST "$BASE/api/quests/ID/complete" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/quests/:id/abandon** — Abandona a quest (−10 XP).

```bash
curl -s -X POST "$BASE/api/quests/ID/abandon" \
  -H "Authorization: Bearer $TOKEN"
```

**DELETE /api/quests/:id** — Apaga a quest. Se estiver ativa, conta como abandono (−10 XP).

```bash
curl -s -X DELETE "$BASE/api/quests/ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Vícios

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/vices` | Vícios rastreados com dias limpos, recorde e recaídas. |
| `POST` | `/api/vices` | Começa a rastrear um vício. clean_days: há quantos dias já está limpo (padrão 0). O novo entra em foco. |
| `PATCH` | `/api/vices/:id` | Renomeia, coloca em foco (focus: true tira o foco dos outros) ou define o plano para a hora difícil (plan; "" apaga). |
| `DELETE` | `/api/vices/:id` | Para de rastrear e apaga o histórico de recaídas. |
| `POST` | `/api/vices/:id/relapses` | Registra uma recaída: zera o contador (o recorde fica guardado) e tira 20 XP. Revisar em até 24h devolve 10. Devolve relapse_id para desfazer. |
| `DELETE` | `/api/vices/:id/relapses/:relapseId` | Desfaz uma recaída registrada por engano: o contador e o recorde voltam e o XP perdido é devolvido. Só vale para a recaída mais recente do vício. |
| `POST` | `/api/vices/:id/relapses/:relapseId/review` | Revisa uma recaída com o que aprendeu (+10 XP se for em até 24h). |

**GET /api/vices** — Vícios rastreados com dias limpos, recorde e recaídas.

```bash
curl -s "$BASE/api/vices" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/vices** — Começa a rastrear um vício. clean_days: há quantos dias já está limpo (padrão 0). O novo entra em foco.

```bash
curl -s -X POST "$BASE/api/vices" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Scroll infinito","clean_days":0}'
```

**PATCH /api/vices/:id** — Renomeia, coloca em foco (focus: true tira o foco dos outros) ou define o plano para a hora difícil (plan; "" apaga).

```bash
curl -s -X PATCH "$BASE/api/vices/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Redes sociais","focus":true,"plan":"Quando a vontade vier, deixo o celular na sala."}'
```

**DELETE /api/vices/:id** — Para de rastrear e apaga o histórico de recaídas.

```bash
curl -s -X DELETE "$BASE/api/vices/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/vices/:id/relapses** — Registra uma recaída: zera o contador (o recorde fica guardado) e tira 20 XP. Revisar em até 24h devolve 10. Devolve relapse_id para desfazer.

```bash
curl -s -X POST "$BASE/api/vices/ID/relapses" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"trigger":"Tédio","note":"À noite, cansado"}'
```

**DELETE /api/vices/:id/relapses/:relapseId** — Desfaz uma recaída registrada por engano: o contador e o recorde voltam e o XP perdido é devolvido. Só vale para a recaída mais recente do vício.

```bash
curl -s -X DELETE "$BASE/api/vices/ID/relapses/RELAPSE_ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/vices/:id/relapses/:relapseId/review** — Revisa uma recaída com o que aprendeu (+10 XP se for em até 24h).

```bash
curl -s -X POST "$BASE/api/vices/ID/relapses/RELAPSE_ID/review" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"lesson":"Celular carregando fora do quarto"}'
```

## Rotina

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/routine/blocks` | Todos os blocos da rotina semanal. |
| `GET` | `/api/routine/day` | Blocos de um dia, em ordem. Padrão: hoje. |
| `POST` | `/api/routine/blocks` | Cria um bloco de tempo. category: work, exercise, study, leisure, routine, other. weekdays: 0 = domingo. |
| `PATCH` | `/api/routine/blocks/:id` | Edita um bloco. |
| `DELETE` | `/api/routine/blocks/:id` | Apaga um bloco. |

**GET /api/routine/blocks** — Todos os blocos da rotina semanal.

```bash
curl -s "$BASE/api/routine/blocks" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/routine/day** — Blocos de um dia, em ordem. Padrão: hoje.

- `day`: YYYY-MM-DD (opcional)

```bash
curl -s "$BASE/api/routine/day" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/routine/blocks** — Cria um bloco de tempo. category: work, exercise, study, leisure, routine, other. weekdays: 0 = domingo.

```bash
curl -s -X POST "$BASE/api/routine/blocks" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Academia","start":"06:30","end":"07:30","category":"exercise","weekdays":[1,3,5]}'
```

**PATCH /api/routine/blocks/:id** — Edita um bloco.

```bash
curl -s -X PATCH "$BASE/api/routine/blocks/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"end":"08:00"}'
```

**DELETE /api/routine/blocks/:id** — Apaga um bloco.

```bash
curl -s -X DELETE "$BASE/api/routine/blocks/ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Desafios

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/challenges` | Catálogo de desafios, o ativo (se houver) e os concluídos. |
| `POST` | `/api/challenges/:slug/start` | Começa um desafio hoje (um por vez). slugs: monk-mode, screen-fast, gym-month, money-reset. |
| `POST` | `/api/challenges/active/rules/:index/toggle` | Marca ou desmarca uma regra do desafio hoje (índice começa em 0). Todas cumpridas = +10 XP; completar os dias = +60 XP e medalha. |
| `POST` | `/api/challenges/active/quit` | Desiste do desafio ativo (o XP dos dias cumpridos fica). |

**GET /api/challenges** — Catálogo de desafios, o ativo (se houver) e os concluídos.

```bash
curl -s "$BASE/api/challenges" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/challenges/:slug/start** — Começa um desafio hoje (um por vez). slugs: monk-mode, screen-fast, gym-month, money-reset.

```bash
curl -s -X POST "$BASE/api/challenges/monk-mode/start" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/challenges/active/rules/:index/toggle** — Marca ou desmarca uma regra do desafio hoje (índice começa em 0). Todas cumpridas = +10 XP; completar os dias = +60 XP e medalha.

```bash
curl -s -X POST "$BASE/api/challenges/active/rules/0/toggle" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/challenges/active/quit** — Desiste do desafio ativo (o XP dos dias cumpridos fica).

```bash
curl -s -X POST "$BASE/api/challenges/active/quit" \
  -H "Authorization: Bearer $TOKEN"
```

## Canalização

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/channelings` | Histórico do Fluir (impulso transformado em ação), mais recentes primeiro. |
| `GET` | `/api/channelings/actions` | Sugestões de ações para onde mandar a energia do impulso. *(sem token)* |
| `POST` | `/api/channelings` | Registra uma vez no Fluir (uma vontade vencida): vontade antes e depois (0 a 10) e a ação feita. vice_id liga a vontade a um vício. A primeira do dia dá +20 XP. |

**GET /api/channelings** — Histórico do Fluir (impulso transformado em ação), mais recentes primeiro.

- `limit`: padrão 50

```bash
curl -s "$BASE/api/channelings" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/channelings/actions** — Sugestões de ações para onde mandar a energia do impulso.

```bash
curl -s "$BASE/api/channelings/actions"
```

**POST /api/channelings** — Registra uma vez no Fluir (uma vontade vencida): vontade antes e depois (0 a 10) e a ação feita. vice_id liga a vontade a um vício. A primeira do dia dá +20 XP.

```bash
curl -s -X POST "$BASE/api/channelings" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"urge_before":8,"urge_after":3,"action":"Banho gelado","breathing_minutes":5,"reason":"Quero chegar nos 90 dias","note":"","vice_id":null}'
```

## Egos

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/egos/today` | Placar de hoje entre o lado forte e o fraco, linha do tempo dos votos e a reflexão do dia. |
| `GET` | `/api/egos/reflections` | Histórico das reflexões diárias (quem venceu cada dia). |
| `PUT` | `/api/egos/reflection` | Registra quem dominou hoje: good (disciplina) ou bad (impulso). A primeira do dia dá +10 XP; trocar depois não dá mais. |
| `PATCH` | `/api/egos` | Renomeia os egos e escreve a ficha de cada um. |

**GET /api/egos/today** — Placar de hoje entre o lado forte e o fraco, linha do tempo dos votos e a reflexão do dia.

```bash
curl -s "$BASE/api/egos/today" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/egos/reflections** — Histórico das reflexões diárias (quem venceu cada dia).

- `limit`: padrão 90

```bash
curl -s "$BASE/api/egos/reflections" \
  -H "Authorization: Bearer $TOKEN"
```

**PUT /api/egos/reflection** — Registra quem dominou hoje: good (disciplina) ou bad (impulso). A primeira do dia dá +10 XP; trocar depois não dá mais.

```bash
curl -s -X PUT "$BASE/api/egos/reflection" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"winner":"good"}'
```

**PATCH /api/egos** — Renomeia os egos e escreve a ficha de cada um.

```bash
curl -s -X PATCH "$BASE/api/egos" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"good_name":"Titã","bad_name":"Sombra","good_profile":"Acorda cedo e treina mesmo cansado","bad_profile":"Aparece à noite e diz \"só 5 minutinhos\""}'
```

## Calendário

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/calendar` | Mapa do mês: XP ganho e perdido por dia, dia ativo, dia forte (100+ XP) e quem venceu (egos). |
| `GET` | `/api/calendar/:day` | Tudo que aconteceu num dia: eventos de XP, checklist, diário, vezes no Fluir, reflexão. |

**GET /api/calendar** — Mapa do mês: XP ganho e perdido por dia, dia ativo, dia forte (100+ XP) e quem venceu (egos).

- `month`: YYYY-MM (padrão: mês atual)

```bash
curl -s "$BASE/api/calendar" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/calendar/:day** — Tudo que aconteceu num dia: eventos de XP, checklist, diário, vezes no Fluir, reflexão.

```bash
curl -s "$BASE/api/calendar/2026-12-12" \
  -H "Authorization: Bearer $TOKEN"
```

## Identidade, valores e princípios

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/identity` | Identidade: quem você é e os seus valores e princípios (o que sustenta e o que rejeita). É o critério que orienta as metas. |
| `PUT` | `/api/identity` | Define a identidade. |

**GET /api/identity** — Identidade: quem você é e os seus valores e princípios (o que sustenta e o que rejeita). É o critério que orienta as metas.

```bash
curl -s "$BASE/api/identity" \
  -H "Authorization: Bearer $TOKEN"
```

**PUT /api/identity** — Define a identidade.

```bash
curl -s -X PUT "$BASE/api/identity" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"who_i_am":"Alguém que cumpre o que promete a si mesmo","i_sustain":[{"title":"Para mim mesmo","items":["Treino","Sono","Honestidade"]},{"title":"Para minha companheira","items":["Presença"]}],"i_reject":["Rolagem infinita","Promessa vazia"]}'
```

## Metas, planos de ação e semana

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/goals` | Metas com progresso, plano de ação (6 campos), ações, hábitos e blocos de rotina ligados. status: active (padrão), achieved, dropped ou all. |
| `POST` | `/api/goals` | Cria uma meta. Áreas: health, career, finance, relationships, mind, learning, leisure, spirituality, personal. Os campos do plano de ação são opcionais. |
| `GET` | `/api/goals/:id` | Uma meta com plano de ação, ações, hábitos e blocos de rotina. |
| `PATCH` | `/api/goals/:id` | Edita a meta, o plano de ação ou a métrica (ex.: atualizar metric_current). |
| `POST` | `/api/goals/:id/achieve` | Marca a meta como alcançada (+50 XP). |
| `POST` | `/api/goals/:id/drop` | Desiste da meta, sem perder XP (metas mudam; tudo bem). |
| `POST` | `/api/goals/:id/reopen` | Reabre uma meta alcançada ou abandonada. |
| `DELETE` | `/api/goals/:id` | Apaga a meta e suas ações. Hábitos e blocos ligados continuam, só perdem o vínculo. |
| `POST` | `/api/goals/:id/actions` | Adiciona uma ação ao plano da meta: o quê, como e quando. |
| `PATCH` | `/api/goals/:id/actions/:actionId` | Edita uma ação. status: todo, doing ou done (done dá +10 XP; voltar desfaz). |
| `DELETE` | `/api/goals/:id/actions/:actionId` | Remove uma ação do plano. |
| `POST` | `/api/goals/:id/actions/:actionId/schedule` | Leva a ação para a rotina: cria um bloco de tempo ligado à meta e à ação. |
| `POST` | `/api/goals/:id/habits` | Cria um hábito que sustenta a meta (aparece no checklist e conta no progresso da meta). |
| `GET` | `/api/weeks/current` | A semana atual: até 3 metas prioritárias, foco e revisão. |
| `GET` | `/api/weeks` | Histórico das semanas (prioridades e revisões). |
| `PUT` | `/api/weeks/:weekStart` | Define as prioridades (no máximo 3 metas) e o foco da semana. weekStart: qualquer dia da semana (vira a segunda-feira). |
| `POST` | `/api/weeks/:weekStart/review` | Revisão semanal: como a pessoa está (feeling, de 1 = mal a 5 = muito bem), o que avançou, o que travou, o que ajustar e as metas que perderam o sentido (rethink). Basta um dos campos. A primeira revisão da semana dá +20 XP. |

**GET /api/goals** — Metas com progresso, plano de ação (6 campos), ações, hábitos e blocos de rotina ligados. status: active (padrão), achieved, dropped ou all.

- `status`: active|achieved|dropped|all
- `area`: health|career|finance|… (opcional)

```bash
curl -s "$BASE/api/goals" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/goals** — Cria uma meta. Áreas: health, career, finance, relationships, mind, learning, leisure, spirituality, personal. Os campos do plano de ação são opcionais.

```bash
curl -s -X POST "$BASE/api/goals" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Correr uma meia maratona","area":"health","why":"Provar para mim que consigo constância","target_date":"2027-06-30","metric_unit":"km","metric_start":5,"metric_target":21,"metric_current":5,"obstacles":"Preguiça de manhã","short_term_benefits":"Mais energia","mid_term_benefits":"Saúde e disciplina","if_then_plan":"Se chover, faço esteira","expected_feeling":"Orgulho"}'
```

**GET /api/goals/:id** — Uma meta com plano de ação, ações, hábitos e blocos de rotina.

```bash
curl -s "$BASE/api/goals/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**PATCH /api/goals/:id** — Edita a meta, o plano de ação ou a métrica (ex.: atualizar metric_current).

```bash
curl -s -X PATCH "$BASE/api/goals/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"metric_current":10,"if_then_plan":"Se faltar tempo, corro 20 minutos"}'
```

**POST /api/goals/:id/achieve** — Marca a meta como alcançada (+50 XP).

```bash
curl -s -X POST "$BASE/api/goals/ID/achieve" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/goals/:id/drop** — Desiste da meta, sem perder XP (metas mudam; tudo bem).

```bash
curl -s -X POST "$BASE/api/goals/ID/drop" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/goals/:id/reopen** — Reabre uma meta alcançada ou abandonada.

```bash
curl -s -X POST "$BASE/api/goals/ID/reopen" \
  -H "Authorization: Bearer $TOKEN"
```

**DELETE /api/goals/:id** — Apaga a meta e suas ações. Hábitos e blocos ligados continuam, só perdem o vínculo.

```bash
curl -s -X DELETE "$BASE/api/goals/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/goals/:id/actions** — Adiciona uma ação ao plano da meta: o quê, como e quando.

```bash
curl -s -X POST "$BASE/api/goals/ID/actions" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Comprar tênis de corrida","how":"Loja do shopping, até R$ 400","due_day":"2026-12-20"}'
```

**PATCH /api/goals/:id/actions/:actionId** — Edita uma ação. status: todo, doing ou done (done dá +10 XP; voltar desfaz).

```bash
curl -s -X PATCH "$BASE/api/goals/ID/actions/ACTION_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"doing","due_day":"2026-12-22"}'
```

**DELETE /api/goals/:id/actions/:actionId** — Remove uma ação do plano.

```bash
curl -s -X DELETE "$BASE/api/goals/ID/actions/ACTION_ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/goals/:id/actions/:actionId/schedule** — Leva a ação para a rotina: cria um bloco de tempo ligado à meta e à ação.

```bash
curl -s -X POST "$BASE/api/goals/ID/actions/ACTION_ID/schedule" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"weekdays":[2,4],"start":"19:00","end":"20:00","category":"study"}'
```

**POST /api/goals/:id/habits** — Cria um hábito que sustenta a meta (aparece no checklist e conta no progresso da meta).

```bash
curl -s -X POST "$BASE/api/goals/ID/habits" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"label":"Correr 30 min","frequency":"weekdays","weekdays":[1,3,5]}'
```

**GET /api/weeks/current** — A semana atual: até 3 metas prioritárias, foco e revisão.

```bash
curl -s "$BASE/api/weeks/current" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/weeks** — Histórico das semanas (prioridades e revisões).

```bash
curl -s "$BASE/api/weeks" \
  -H "Authorization: Bearer $TOKEN"
```

**PUT /api/weeks/:weekStart** — Define as prioridades (no máximo 3 metas) e o foco da semana. weekStart: qualquer dia da semana (vira a segunda-feira).

```bash
curl -s -X PUT "$BASE/api/weeks/2026-12-07" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"priorities":["ID_META_1","ID_META_2"],"focus":"Constância no treino"}'
```

**POST /api/weeks/:weekStart/review** — Revisão semanal: como a pessoa está (feeling, de 1 = mal a 5 = muito bem), o que avançou, o que travou, o que ajustar e as metas que perderam o sentido (rethink). Basta um dos campos. A primeira revisão da semana dá +20 XP.

```bash
curl -s -X POST "$BASE/api/weeks/2026-12-07/review" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"feeling":4,"went_well":"Treinei 3x","got_stuck":"Diário à noite","adjust":"Escrever no almoço","rethink":["ID_META_1"]}'
```

## Vision board

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/vision-board` | Itens do vision board de um ano (imagens com legenda, frases, textos). Padrão: ano atual. |
| `POST` | `/api/vision-board` | Adiciona um item. kind: image (com image_data_url em base64 ou image_url), quote ou text. "text" é a legenda: o que isso representa para você. |
| `PATCH` | `/api/vision-board/:id` | Edita legenda, título, área, meta ligada, ano, posição ou troca a imagem. |
| `PUT` | `/api/vision-board/order` | Reordena os itens: lista de ids na ordem desejada. |
| `DELETE` | `/api/vision-board/:id` | Remove um item (e a imagem enviada). |

**GET /api/vision-board** — Itens do vision board de um ano (imagens com legenda, frases, textos). Padrão: ano atual.

- `year`: YYYY (opcional)

```bash
curl -s "$BASE/api/vision-board" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/vision-board** — Adiciona um item. kind: image (com image_data_url em base64 ou image_url), quote ou text. "text" é a legenda: o que isso representa para você.

```bash
curl -s -X POST "$BASE/api/vision-board" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"kind":"image","title":"Meia maratona","text":"Cruzar a linha de chegada inteiro","image_data_url":"data:image/jpeg;base64,...","area":"health","goal_id":"ID_DA_META","year":2027}'
```

**PATCH /api/vision-board/:id** — Edita legenda, título, área, meta ligada, ano, posição ou troca a imagem.

```bash
curl -s -X PATCH "$BASE/api/vision-board/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"text":"Nova legenda","goal_id":"ID_DA_META"}'
```

**PUT /api/vision-board/order** — Reordena os itens: lista de ids na ordem desejada.

```bash
curl -s -X PUT "$BASE/api/vision-board/order" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"ids":["ID1","ID2","ID3"]}'
```

**DELETE /api/vision-board/:id** — Remove um item (e a imagem enviada).

```bash
curl -s -X DELETE "$BASE/api/vision-board/ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Vídeos (curadoria)

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/videos/categories` | Categorias da curadoria com seus canais. |
| `POST` | `/api/videos/categories` | Cria uma categoria (ex.: Vida, Inglês, Música). |
| `PATCH` | `/api/videos/categories/:id` | Renomeia ou reposiciona uma categoria. |
| `DELETE` | `/api/videos/categories/:id` | Apaga a categoria, seus canais e vídeos guardados (favoritos também). |
| `POST` | `/api/videos/channels` | Adiciona um canal do YouTube a uma categoria e já busca os vídeos. Aceita o ID UC… ou um link youtube.com/channel/UC… |
| `PATCH` | `/api/videos/channels/:id` | Leva um canal para outra categoria, com os vídeos, os vistos e os favoritos dele. |
| `DELETE` | `/api/videos/channels/:id` | Remove um canal e os vídeos guardados dele. |
| `POST` | `/api/videos/refresh` | Busca os vídeos novos e os Shorts dos canais (RSS do YouTube, até 15 por canal por vez; o arquivo vai acumulando). Sem corpo, busca em todos; com older_than_hours, só nos que estão há mais que isso sem busca. |
| `GET` | `/api/videos/feed` | Os vídeos mais recentes de cada canal (padrão 15 por canal), sem os já vistos. Filtre por categoria. |
| `GET` | `/api/videos/search` | Busca em todos os vídeos guardados (ignora acento e caixa; "jejum" acha "jejuar"). |
| `GET` | `/api/videos/favorites` | Vídeos favoritos: os dos canais e os guardados pelo link (channel_id vazio). |
| `POST` | `/api/videos/favorites` | Favorita um vídeo pelo link do YouTube (ou ID). O canal não precisa estar na curadoria. |
| `PUT` | `/api/videos/:youtubeId/watched` | Marca como visto (some do feed). |
| `DELETE` | `/api/videos/:youtubeId/watched` | Desmarca como visto (volta ao feed). |
| `PUT` | `/api/videos/:youtubeId/favorite` | Favorita. |
| `DELETE` | `/api/videos/:youtubeId/favorite` | Tira dos favoritos. |
| `GET` | `/api/videos/courses` | Cursos guardados, na ordem que a pessoa escolheu. |
| `POST` | `/api/videos/courses` | Guarda o link de um curso (http ou https). Sem título, usa o nome do site. |
| `PATCH` | `/api/videos/courses/:id` | Muda um curso: título, posição, meta (goal_id; null solta), concluído (done: true/false). |
| `POST` | `/api/videos/courses/:id/certificate` | Anexa o certificado do curso (PDF, PNG, JPG ou WEBP, até 4 MB): corpo binário, Content-Type do arquivo e o nome em X-Filename. Troca o anterior. |
| `DELETE` | `/api/videos/courses/:id/certificate` | Tira o certificado do curso. |
| `DELETE` | `/api/videos/courses/:id` | Tira um curso da lista. O site não é afetado. |
| `GET` | `/api/videos/courses/:id/secret` | Login e senha do curso. Só a sessão logada vê; não pede senha de novo. |
| `PUT` | `/api/videos/courses/:id/secret` | Guarda login e senha do curso. Campos vazios são aceitos. |

**GET /api/videos/categories** — Categorias da curadoria com seus canais.

```bash
curl -s "$BASE/api/videos/categories" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/videos/categories** — Cria uma categoria (ex.: Vida, Inglês, Música).

```bash
curl -s -X POST "$BASE/api/videos/categories" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Inglês"}'
```

**PATCH /api/videos/categories/:id** — Renomeia ou reposiciona uma categoria.

```bash
curl -s -X PATCH "$BASE/api/videos/categories/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Idiomas"}'
```

**DELETE /api/videos/categories/:id** — Apaga a categoria, seus canais e vídeos guardados (favoritos também).

```bash
curl -s -X DELETE "$BASE/api/videos/categories/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/videos/channels** — Adiciona um canal do YouTube a uma categoria e já busca os vídeos. Aceita o ID UC… ou um link youtube.com/channel/UC…

```bash
curl -s -X POST "$BASE/api/videos/channels" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"category_id":"ID_DA_CATEGORIA","youtube_channel":"UCiKhN0fi01tPKjK5tweGL2Q","name":"Rafael Gratta"}'
```

**PATCH /api/videos/channels/:id** — Leva um canal para outra categoria, com os vídeos, os vistos e os favoritos dele.

```bash
curl -s -X PATCH "$BASE/api/videos/channels/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"category_id":"ID_DA_CATEGORIA"}'
```

**DELETE /api/videos/channels/:id** — Remove um canal e os vídeos guardados dele.

```bash
curl -s -X DELETE "$BASE/api/videos/channels/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/videos/refresh** — Busca os vídeos novos e os Shorts dos canais (RSS do YouTube, até 15 por canal por vez; o arquivo vai acumulando). Sem corpo, busca em todos; com older_than_hours, só nos que estão há mais que isso sem busca.

```bash
curl -s -X POST "$BASE/api/videos/refresh" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"older_than_hours":6}'
```

**GET /api/videos/feed** — Os vídeos mais recentes de cada canal (padrão 15 por canal), sem os já vistos. Filtre por categoria.

- `category_id`: opcional
- `per_channel`: padrão 15
- `include_watched`: true|false (padrão false)

```bash
curl -s "$BASE/api/videos/feed" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/videos/search** — Busca em todos os vídeos guardados (ignora acento e caixa; "jejum" acha "jejuar").

- `q`: texto
- `limit`: padrão 30

```bash
curl -s "$BASE/api/videos/search" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/videos/favorites** — Vídeos favoritos: os dos canais e os guardados pelo link (channel_id vazio).

```bash
curl -s "$BASE/api/videos/favorites" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/videos/favorites** — Favorita um vídeo pelo link do YouTube (ou ID). O canal não precisa estar na curadoria.

```bash
curl -s -X POST "$BASE/api/videos/favorites" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://www.youtube.com/watch?v=iqr3khMncqM"}'
```

**PUT /api/videos/:youtubeId/watched** — Marca como visto (some do feed).

```bash
curl -s -X PUT "$BASE/api/videos/VIDEO_ID/watched" \
  -H "Authorization: Bearer $TOKEN"
```

**DELETE /api/videos/:youtubeId/watched** — Desmarca como visto (volta ao feed).

```bash
curl -s -X DELETE "$BASE/api/videos/VIDEO_ID/watched" \
  -H "Authorization: Bearer $TOKEN"
```

**PUT /api/videos/:youtubeId/favorite** — Favorita.

```bash
curl -s -X PUT "$BASE/api/videos/VIDEO_ID/favorite" \
  -H "Authorization: Bearer $TOKEN"
```

**DELETE /api/videos/:youtubeId/favorite** — Tira dos favoritos.

```bash
curl -s -X DELETE "$BASE/api/videos/VIDEO_ID/favorite" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/videos/courses** — Cursos guardados, na ordem que a pessoa escolheu.

```bash
curl -s "$BASE/api/videos/courses" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/videos/courses** — Guarda o link de um curso (http ou https). Sem título, usa o nome do site.

```bash
curl -s -X POST "$BASE/api/videos/courses" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://www.alura.com.br/curso-online-python","title":"Python básico"}'
```

**PATCH /api/videos/courses/:id** — Muda um curso: título, posição, meta (goal_id; null solta), concluído (done: true/false).

```bash
curl -s -X PATCH "$BASE/api/videos/courses/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Python intermediário","goal_id":"ID_DA_META","done":true}'
```

**POST /api/videos/courses/:id/certificate** — Anexa o certificado do curso (PDF, PNG, JPG ou WEBP, até 4 MB): corpo binário, Content-Type do arquivo e o nome em X-Filename. Troca o anterior.

```bash
curl -s -X POST "$BASE/api/videos/courses/ID/certificate" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: image/jpeg' -H 'X-Filename: foto.jpg' \
  --data-binary @foto.jpg
```

**DELETE /api/videos/courses/:id/certificate** — Tira o certificado do curso.

```bash
curl -s -X DELETE "$BASE/api/videos/courses/ID/certificate" \
  -H "Authorization: Bearer $TOKEN"
```

**DELETE /api/videos/courses/:id** — Tira um curso da lista. O site não é afetado.

```bash
curl -s -X DELETE "$BASE/api/videos/courses/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/videos/courses/:id/secret** — Login e senha do curso. Só a sessão logada vê; não pede senha de novo.

```bash
curl -s "$BASE/api/videos/courses/ID/secret" \
  -H "Authorization: Bearer $TOKEN"
```

**PUT /api/videos/courses/:id/secret** — Guarda login e senha do curso. Campos vazios são aceitos.

```bash
curl -s -X PUT "$BASE/api/videos/courses/ID/secret" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"login":"usuario","password":"senha"}'
```

## Notas (Markdown, ligações e mapa)

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/notes` | Lista notas (fixadas primeiro, depois as editadas por último). Filtre por busca, pasta, tag ou item ligado. As notas do cofre só aparecem com vault=true e o cofre aberto. |
| `GET` | `/api/notes/folders` | Pastas e tags com a contagem de notas. |
| `GET` | `/api/notes/link-targets` | Itens que podem ser ligados a uma nota (metas, ações, hábitos, blocos de rotina, quests, vícios, notas, vision board). |
| `GET` | `/api/notes/graph` | Mapa de relações: nós (notas e itens ligados) e arestas (ligações e links [[Título]]). Use para desenhar o grafo. Notas do cofre nunca entram, nem com ele aberto. |
| `POST` | `/api/notes` | Cria uma nota em Markdown. Use [[Título]] no texto para ligar a outra nota e "links" para ligar a metas, hábitos, rotina etc. hidden: true cria já no cofre (precisa do cofre aberto). |
| `PATCH` | `/api/notes/:id` | Edita título, conteúdo, pasta, tags, fixada, ligações (links substitui a lista inteira) ou cofre (hidden: true guarda no cofre e não precisa dele aberto; tirar precisa). |
| `PUT` | `/api/notes/:id/links` | Substitui as ligações da nota. type: goal, goal_action, habit, routine_block, quest, vice, note, vision_item, course. |
| `DELETE` | `/api/notes/:id` | Apaga a nota. |
| `GET` | `/api/notes/vault` | Estado do cofre nesta sessão: aberto ou trancado e até quando. A contagem de notas só vem com ele aberto. |
| `POST` | `/api/notes/vault/unlock` | Abre o cofre com a senha do login. Vale só para esta sessão e tranca depois de 10 minutos sem uso. Token de API não abre o cofre. |
| `POST` | `/api/notes/vault/lock` | Tranca o cofre nesta sessão. |
| `POST` | `/api/notes/import` | Importa arquivos .md: cada item tem "path" (vira pasta e título) e "content". Reimportar atualiza as notas em vez de duplicar. |
| `GET` | `/api/notes/bundles` | Pacotes de notas que vieram junto com o servidor (pasta backend/import) e se já foram importados. |
| `POST` | `/api/notes/bundles/:name/import` | Importa um pacote da pasta backend/import (ex.: vida-pessoal). Pastas viram pastas; reimportar atualiza. |
| `GET` | `/api/notes/:id` | Uma nota completa: conteúdo, itens ligados, links [[Título]] resolvidos e quem menciona esta nota (backlinks). |

**GET /api/notes** — Lista notas (fixadas primeiro, depois as editadas por último). Filtre por busca, pasta, tag ou item ligado. As notas do cofre só aparecem com vault=true e o cofre aberto.

- `vault`: true = só as notas do cofre (precisa do cofre aberto)
- `q`: texto (título e conteúdo, sem acento)
- `folder`: pasta
- `tag`: tag
- `linked_type`: goal, goal_action, habit, routine_block, quest, vice, note, vision_item, course
- `linked_id`: id do item ligado
- `limit`: padrão 200

```bash
curl -s "$BASE/api/notes" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/notes/folders** — Pastas e tags com a contagem de notas.

```bash
curl -s "$BASE/api/notes/folders" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/notes/link-targets** — Itens que podem ser ligados a uma nota (metas, ações, hábitos, blocos de rotina, quests, vícios, notas, vision board).

- `q`: filtro por nome (opcional)

```bash
curl -s "$BASE/api/notes/link-targets" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/notes/graph** — Mapa de relações: nós (notas e itens ligados) e arestas (ligações e links [[Título]]). Use para desenhar o grafo. Notas do cofre nunca entram, nem com ele aberto.

```bash
curl -s "$BASE/api/notes/graph" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/notes** — Cria uma nota em Markdown. Use [[Título]] no texto para ligar a outra nota e "links" para ligar a metas, hábitos, rotina etc. hidden: true cria já no cofre (precisa do cofre aberto).

```bash
curl -s -X POST "$BASE/api/notes" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Ideias de treino","body":"## Ideias\n- Correr na praia\n\nVer também [[Metas]]","folder":"Saúde","tags":["treino","ideias"],"pinned":false,"links":[{"type":"goal","id":"ID_DA_META"}]}'
```

**PATCH /api/notes/:id** — Edita título, conteúdo, pasta, tags, fixada, ligações (links substitui a lista inteira) ou cofre (hidden: true guarda no cofre e não precisa dele aberto; tirar precisa).

```bash
curl -s -X PATCH "$BASE/api/notes/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"body":"Texto novo em **Markdown**","tags":["treino"],"pinned":true,"hidden":false}'
```

**PUT /api/notes/:id/links** — Substitui as ligações da nota. type: goal, goal_action, habit, routine_block, quest, vice, note, vision_item, course.

```bash
curl -s -X PUT "$BASE/api/notes/ID/links" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"links":[{"type":"goal","id":"ID_DA_META"},{"type":"routine_block","id":"ID_DO_BLOCO"}]}'
```

**DELETE /api/notes/:id** — Apaga a nota.

```bash
curl -s -X DELETE "$BASE/api/notes/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/notes/vault** — Estado do cofre nesta sessão: aberto ou trancado e até quando. A contagem de notas só vem com ele aberto.

```bash
curl -s "$BASE/api/notes/vault" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/notes/vault/unlock** — Abre o cofre com a senha do login. Vale só para esta sessão e tranca depois de 10 minutos sem uso. Token de API não abre o cofre.

```bash
curl -s -X POST "$BASE/api/notes/vault/unlock" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"password":"a senha do login"}'
```

**POST /api/notes/vault/lock** — Tranca o cofre nesta sessão.

```bash
curl -s -X POST "$BASE/api/notes/vault/lock" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/notes/import** — Importa arquivos .md: cada item tem "path" (vira pasta e título) e "content". Reimportar atualiza as notas em vez de duplicar.

```bash
curl -s -X POST "$BASE/api/notes/import" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"files":[{"path":"Trabalho/Carreira.md","content":"---\napple-note-id: abc\n---\n# Carreira\n…"}],"source":"meu-vault"}'
```

**GET /api/notes/bundles** — Pacotes de notas que vieram junto com o servidor (pasta backend/import) e se já foram importados.

```bash
curl -s "$BASE/api/notes/bundles" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/notes/bundles/:name/import** — Importa um pacote da pasta backend/import (ex.: vida-pessoal). Pastas viram pastas; reimportar atualiza.

```bash
curl -s -X POST "$BASE/api/notes/bundles/search_notes/import" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/notes/:id** — Uma nota completa: conteúdo, itens ligados, links [[Título]] resolvidos e quem menciona esta nota (backlinks).

```bash
curl -s "$BASE/api/notes/ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Shorts (baralho com orçamento de tempo)

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/shorts/session` | Sessão de Shorts: tempo que resta, bloqueio e o baralho (finito, canais intercalados, os não vistos primeiro). |
| `POST` | `/api/shorts/session/consume` | Desconta segundos assistidos do orçamento (o app manda a cada poucos segundos de reprodução). Zerou = bloqueia por cooldown_hours. |
| `PUT` | `/api/shorts/:youtubeId/seen` | Marca um Short como visto (para o próximo baralho não repetir; guarda os últimos 300). |
| `GET` | `/api/shorts` | Todos os Shorts guardados, mais recentes primeiro. |
| `PATCH` | `/api/shorts/settings` | Liga/desliga a aba e ajusta minutos por sessão, horas de espera e tamanho do baralho. |

**GET /api/shorts/session** — Sessão de Shorts: tempo que resta, bloqueio e o baralho (finito, canais intercalados, os não vistos primeiro).

```bash
curl -s "$BASE/api/shorts/session" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/shorts/session/consume** — Desconta segundos assistidos do orçamento (o app manda a cada poucos segundos de reprodução). Zerou = bloqueia por cooldown_hours.

```bash
curl -s -X POST "$BASE/api/shorts/session/consume" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"seconds":5}'
```

**PUT /api/shorts/:youtubeId/seen** — Marca um Short como visto (para o próximo baralho não repetir; guarda os últimos 300).

```bash
curl -s -X PUT "$BASE/api/shorts/VIDEO_ID/seen" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/shorts** — Todos os Shorts guardados, mais recentes primeiro.

- `limit`: padrão 100

```bash
curl -s "$BASE/api/shorts" \
  -H "Authorization: Bearer $TOKEN"
```

**PATCH /api/shorts/settings** — Liga/desliga a aba e ajusta minutos por sessão, horas de espera e tamanho do baralho.

```bash
curl -s -X PATCH "$BASE/api/shorts/settings" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"enabled":true,"minutes":5,"cooldown_hours":1,"deck_size":200}'
```

## Música de fundo

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/music` | Música de fundo do app: lista de faixas do YouTube (tracks, tocadas em sequência), volume e se está ligada. |
| `PATCH` | `/api/music` | Muda o volume (0 a 100) ou liga/desliga o player. Para as faixas, use /api/music/tracks. |
| `POST` | `/api/music/tracks` | Acrescenta uma faixa no fim da lista (link ou ID do YouTube; o vídeo precisa permitir tocar fora do site). Sem title/artist, vêm do YouTube. Faixa que já está na lista não se repete. |
| `PATCH` | `/api/music/tracks/:video_id` | Corrige o título ou o artista de uma faixa. |
| `DELETE` | `/api/music/tracks/:video_id` | Tira uma faixa da lista. |

**GET /api/music** — Música de fundo do app: lista de faixas do YouTube (tracks, tocadas em sequência), volume e se está ligada.

```bash
curl -s "$BASE/api/music" \
  -H "Authorization: Bearer $TOKEN"
```

**PATCH /api/music** — Muda o volume (0 a 100) ou liga/desliga o player. Para as faixas, use /api/music/tracks.

```bash
curl -s -X PATCH "$BASE/api/music" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"volume":40,"enabled":true}'
```

**POST /api/music/tracks** — Acrescenta uma faixa no fim da lista (link ou ID do YouTube; o vídeo precisa permitir tocar fora do site). Sem title/artist, vêm do YouTube. Faixa que já está na lista não se repete.

```bash
curl -s -X POST "$BASE/api/music/tracks" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"video":"https://www.youtube.com/watch?v=iqr3khMncqM","title":"","artist":""}'
```

**PATCH /api/music/tracks/:video_id** — Corrige o título ou o artista de uma faixa.

```bash
curl -s -X PATCH "$BASE/api/music/tracks/:video_id" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Idea 25","artist":"Gibran Alcocer"}'
```

**DELETE /api/music/tracks/:video_id** — Tira uma faixa da lista.

```bash
curl -s -X DELETE "$BASE/api/music/tracks/:video_id" \
  -H "Authorization: Bearer $TOKEN"
```

## Treinos

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/workouts/plans` | Fichas de treino. |
| `POST` | `/api/workouts/plans` | Cria uma ficha. kind: weight ou cardio (para cardio, reps = minutos). |
| `PATCH` | `/api/workouts/plans/:id` | Edita uma ficha. |
| `DELETE` | `/api/workouts/plans/:id` | Apaga uma ficha (o histórico fica). |
| `GET` | `/api/workouts/sessions` | Treinos feitos, mais recentes primeiro. |
| `POST` | `/api/workouts/sessions` | Registra um treino feito (+15 XP). sets: uma linha por série. |
| `GET` | `/api/workouts/progress` | Evolução: carga máxima por treino de um exercício e volume por semana. |

**GET /api/workouts/plans** — Fichas de treino.

```bash
curl -s "$BASE/api/workouts/plans" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/workouts/plans** — Cria uma ficha. kind: weight ou cardio (para cardio, reps = minutos).

```bash
curl -s -X POST "$BASE/api/workouts/plans" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Treino A · Peito e tríceps","goal":"Hipertrofia","duration_minutes":60,"rest_seconds":90,"exercises":[{"name":"Supino reto","kind":"weight","sets":4,"reps":10,"weight_kg":60,"rir":2}]}'
```

**PATCH /api/workouts/plans/:id** — Edita uma ficha.

```bash
curl -s -X PATCH "$BASE/api/workouts/plans/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"rest_seconds":120}'
```

**DELETE /api/workouts/plans/:id** — Apaga uma ficha (o histórico fica).

```bash
curl -s -X DELETE "$BASE/api/workouts/plans/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/workouts/sessions** — Treinos feitos, mais recentes primeiro.

- `limit`: padrão 50

```bash
curl -s "$BASE/api/workouts/sessions" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/workouts/sessions** — Registra um treino feito (+15 XP). sets: uma linha por série.

```bash
curl -s -X POST "$BASE/api/workouts/sessions" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"plan_id":"ID_DA_FICHA","duration_minutes":55,"sets":[{"exercise":"Supino reto","weight_kg":62.5,"reps":10,"done":true}]}'
```

**GET /api/workouts/progress** — Evolução: carga máxima por treino de um exercício e volume por semana.

- `exercise`: nome do exercício (opcional)

```bash
curl -s "$BASE/api/workouts/progress" \
  -H "Authorization: Bearer $TOKEN"
```

## Finanças

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/finance/summary` | Resumo do mês: receitas, despesas, saldo e gastos por categoria. |
| `GET` | `/api/finance/entries` | Lançamentos do mês, mais recentes primeiro. |
| `POST` | `/api/finance/entries` | Lança uma receita ou despesa. Com "repeat" (week, month, year) vira recorrente e entra sozinha nos próximos períodos. |
| `POST` | `/api/finance/import` | Lança um extrato inteiro de uma vez (ex.: lido de um print ou PDF do app do banco): todas as linhas em "items", numa chamada só. Não mande transferência entre contas da própria pessoa. Sem ano no extrato, use o ano mais recente que não deixa a data no futuro. type: income (entrada) ou expense (saída); amount positivo; category: Alimentação, Transporte, Moradia, Saúde, Educação, Lazer, Roupas, Assinaturas, Contas, Salário, Freela, Outros (outra vira Outros). O que já está lançado não entra de novo (mesmo dia, tipo e valor; o que veio de conta recorrente vale com até 3 dias de diferença) e volta em "already_there". Ficam de fora, em "left_out" com o motivo: data no futuro, valor zero, pagamento de fatura do cartão, aplicação ou resgate de investimento e linha de saldo (para lançar mesmo assim, use POST /api/finance/entries). "statement_totals" soma as entradas e saídas do extrato (novas e já lançadas), para conferir com o banco. |
| `DELETE` | `/api/finance/entries/:id` | Apaga um lançamento. |
| `GET` | `/api/finance/recurring` | Contas e receitas recorrentes. |
| `DELETE` | `/api/finance/recurring/:id` | Para uma recorrência (os lançamentos já feitos ficam). |
| `GET` | `/api/finance/savings-goals` | Caixinhas (metas de poupança). |
| `POST` | `/api/finance/savings-goals` | Cria uma caixinha. |
| `POST` | `/api/finance/savings-goals/:id/deposit` | Guarda um valor na caixinha. |
| `POST` | `/api/finance/savings-goals/:id/withdraw` | Retira um valor na caixinha. |
| `DELETE` | `/api/finance/savings-goals/:id` | Apaga uma caixinha. |

**GET /api/finance/summary** — Resumo do mês: receitas, despesas, saldo e gastos por categoria.

- `month`: YYYY-MM (padrão: mês atual)

```bash
curl -s "$BASE/api/finance/summary" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/finance/entries** — Lançamentos do mês, mais recentes primeiro.

- `month`: YYYY-MM (padrão: mês atual)

```bash
curl -s "$BASE/api/finance/entries" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/finance/entries** — Lança uma receita ou despesa. Com "repeat" (week, month, year) vira recorrente e entra sozinha nos próximos períodos.

```bash
curl -s -X POST "$BASE/api/finance/entries" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"type":"expense","amount":45.9,"category":"Alimentação","description":"Mercado","day":"2026-12-12","repeat":"none"}'
```

**POST /api/finance/import** — Lança um extrato inteiro de uma vez (ex.: lido de um print ou PDF do app do banco): todas as linhas em "items", numa chamada só. Não mande transferência entre contas da própria pessoa. Sem ano no extrato, use o ano mais recente que não deixa a data no futuro. type: income (entrada) ou expense (saída); amount positivo; category: Alimentação, Transporte, Moradia, Saúde, Educação, Lazer, Roupas, Assinaturas, Contas, Salário, Freela, Outros (outra vira Outros). O que já está lançado não entra de novo (mesmo dia, tipo e valor; o que veio de conta recorrente vale com até 3 dias de diferença) e volta em "already_there". Ficam de fora, em "left_out" com o motivo: data no futuro, valor zero, pagamento de fatura do cartão, aplicação ou resgate de investimento e linha de saldo (para lançar mesmo assim, use POST /api/finance/entries). "statement_totals" soma as entradas e saídas do extrato (novas e já lançadas), para conferir com o banco.

```bash
curl -s -X POST "$BASE/api/finance/import" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"day":"2026-12-10","type":"expense","amount":32.5,"description":"Padaria Pão Quente","category":"Alimentação"},{"day":"2026-12-11","type":"income","amount":150,"description":"Pix recebido","category":"Freela"}]}'
```

**DELETE /api/finance/entries/:id** — Apaga um lançamento.

```bash
curl -s -X DELETE "$BASE/api/finance/entries/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/finance/recurring** — Contas e receitas recorrentes.

```bash
curl -s "$BASE/api/finance/recurring" \
  -H "Authorization: Bearer $TOKEN"
```

**DELETE /api/finance/recurring/:id** — Para uma recorrência (os lançamentos já feitos ficam).

```bash
curl -s -X DELETE "$BASE/api/finance/recurring/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/finance/savings-goals** — Caixinhas (metas de poupança).

```bash
curl -s "$BASE/api/finance/savings-goals" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/finance/savings-goals** — Cria uma caixinha.

```bash
curl -s -X POST "$BASE/api/finance/savings-goals" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Viagem","target":3000}'
```

**POST /api/finance/savings-goals/:id/deposit** — Guarda um valor na caixinha.

```bash
curl -s -X POST "$BASE/api/finance/savings-goals/ID/deposit" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"amount":100}'
```

**POST /api/finance/savings-goals/:id/withdraw** — Retira um valor na caixinha.

```bash
curl -s -X POST "$BASE/api/finance/savings-goals/ID/withdraw" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"amount":100}'
```

**DELETE /api/finance/savings-goals/:id** — Apaga uma caixinha.

```bash
curl -s -X DELETE "$BASE/api/finance/savings-goals/ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Assistente (chat, voz e anexos)

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/assistant` | Como o assistente funciona agora: se a IA está ligada (e qual modelo) ou se responde o cérebro local, quantas ferramentas ele tem e o limite de tokens da conversa. |
| `GET` | `/api/assistant/conversations` | Conversas, da mais recente para a mais antiga. |
| `POST` | `/api/assistant/conversations` | Abre uma conversa nova (vazia). persona_id (de GET /api/personas) faz a conversa ser com essa persona; sem ele, é com o Sigo, o assistente do app. A persona não muda depois. |
| `GET` | `/api/assistant/roteiro` | Roteiro de hoje: o que se faz todo dia (checklist, ações de metas com prazo até hoje, diário, rotina e revisão de recaída), em ordem de horário, com done true (feito), false (falta) ou null (sem como conferir), o próximo item e o bloco da rotina de agora. É o mesmo roteiro que o Sigo usa para guiar. |
| `POST` | `/api/assistant/roteiro/start` | Abre o dia: na primeira chamada do dia, cria uma conversa com o Sigo que começa pela mensagem do roteiro (sem chamar a IA) e devolve a conversa e a mensagem. Nas outras chamadas do mesmo dia, devolve {"started": false}. O app chama ao abrir o Assistente ou o modo voz. |
| `GET` | `/api/assistant/conversations/:id` | Uma conversa com todas as mensagens. |
| `PATCH` | `/api/assistant/conversations/:id` | Renomeia a conversa. |
| `DELETE` | `/api/assistant/conversations/:id` | Apaga a conversa, as mensagens e os anexos dela. |
| `POST` | `/api/assistant/messages` | Manda uma mensagem e recebe a resposta. Com stream=true a resposta vem em NDJSON, uma linha por evento: start, asked (a pergunta foi guardada; traz o conversation_id), tool (cada ferramenta que a IA usa), ping (a cada 10 s), done (o mesmo { data, effects } do modo normal) ou error. Sem conversation_id, abre uma conversa nova, com o Sigo ou com a persona de persona_id (GET /api/personas). voice=true pede resposta curta, boa para ouvir, e a resposta traz reply.speech (frases com fonemas para a voz do aparelho). attachment_ids anexa arquivos enviados antes em /api/assistant/attachments (content pode ficar vazio); com a IA ligada, ela lê fotos, PDFs e arquivos de texto. interrupt=true, junto com conversation_id, para a resposta que ainda vinha nessa conversa: a pessoa falou por cima, e o modelo atende uma mensagem por vez. A interrompida termina com o erro interrupted e não fica na conversa, a não ser que já tenha criado ou marcado algo. Só fechar a conexão não interrompe: a resposta termina e fica guardada. A resposta diz quem respondeu (brain: ai ou local), quais ferramentas foram usadas e o que foi criado (lembretes, notas). |
| `GET` | `/api/assistant/offline` | O que o Companion guarda no aparelho para funcionar sem internet: hoje e os próximos 6 dias (hábitos que vencem, os já feitos e a rotina), lembretes pendentes e próximas ações das metas. Cada hábito traz em said os jeitos de dizer que fez, em inglês e em português; untaught diz quantos ainda não têm. |
| `POST` | `/api/assistant/offline` | Recebe o que a pessoa fez sem internet: hábito feito num dia (até 7 dias atrás) ou lembrete novo, com a hora em que ela disse (said_at, em ms), de onde se conta o "tomorrow at 9". O id é de quem manda: mandar a mesma mudança de novo não repete. Cada uma volta como applied, already (já estava feito) ou refused (hábito arquivado, dia antigo demais ou formato errado), junto com a cópia atualizada. Dia que já fechou ganha o hábito no histórico, mas a sequência não é refeita. |
| `POST` | `/api/assistant/offline/phrases` | Prepara, com a IA, os jeitos de dizer, em inglês e em português, os hábitos que ainda não têm (untaught). Uma chamada ao modelo para todos; sem nenhum faltando, ou sem IA, não faz nada. |
| `POST` | `/api/assistant/attachments` | Envia um arquivo (até 4 MB; o app reduz fotos antes de enviar) para anexar numa mensagem: corpo binário, com Content-Type do arquivo e o nome em X-Filename. Devolve o id para usar em attachment_ids. Ex.: curl --data-binary @foto.jpg -H "Content-Type: image/jpeg" -H "X-Filename: foto.jpg". |
| `POST` | `/api/assistant/transcribe` | Escanear: transcreve fotos ou PDFs de páginas (caderno, papel, print), enviados antes em /api/assistant/attachments, e devolve o texto sem gravar nada. kind: note (Markdown, com título sugerido) ou diary (texto simples, sem título). Precisa da IA ligada. Os anexos são apagados depois da leitura. Para guardar: POST /api/notes ou PUT /api/diary/:day. |
| `GET` | `/api/assistant/tools` | Ferramentas que o assistente usa, com parâmetros em JSON Schema (formato de "tool use"). Só aparecem as dos módulos ligados. |
| `POST` | `/api/assistant/tools/:name` | Executa uma ferramenta direto. Ex.: /api/assistant/tools/search_notes com {"query":"entrevista"}. |

**GET /api/assistant** — Como o assistente funciona agora: se a IA está ligada (e qual modelo) ou se responde o cérebro local, quantas ferramentas ele tem e o limite de tokens da conversa.

```bash
curl -s "$BASE/api/assistant" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/assistant/conversations** — Conversas, da mais recente para a mais antiga.

```bash
curl -s "$BASE/api/assistant/conversations" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/assistant/conversations** — Abre uma conversa nova (vazia). persona_id (de GET /api/personas) faz a conversa ser com essa persona; sem ele, é com o Sigo, o assistente do app. A persona não muda depois.

```bash
curl -s -X POST "$BASE/api/assistant/conversations" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Planejamento da semana","persona_id":null}'
```

**GET /api/assistant/roteiro** — Roteiro de hoje: o que se faz todo dia (checklist, ações de metas com prazo até hoje, diário, rotina e revisão de recaída), em ordem de horário, com done true (feito), false (falta) ou null (sem como conferir), o próximo item e o bloco da rotina de agora. É o mesmo roteiro que o Sigo usa para guiar.

```bash
curl -s "$BASE/api/assistant/roteiro" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/assistant/roteiro/start** — Abre o dia: na primeira chamada do dia, cria uma conversa com o Sigo que começa pela mensagem do roteiro (sem chamar a IA) e devolve a conversa e a mensagem. Nas outras chamadas do mesmo dia, devolve {"started": false}. O app chama ao abrir o Assistente ou o modo voz.

```bash
curl -s -X POST "$BASE/api/assistant/roteiro/start" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{}'
```

**GET /api/assistant/conversations/:id** — Uma conversa com todas as mensagens.

```bash
curl -s "$BASE/api/assistant/conversations/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**PATCH /api/assistant/conversations/:id** — Renomeia a conversa.

```bash
curl -s -X PATCH "$BASE/api/assistant/conversations/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Ideias de carreira"}'
```

**DELETE /api/assistant/conversations/:id** — Apaga a conversa, as mensagens e os anexos dela.

```bash
curl -s -X DELETE "$BASE/api/assistant/conversations/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/assistant/messages** — Manda uma mensagem e recebe a resposta. Com stream=true a resposta vem em NDJSON, uma linha por evento: start, asked (a pergunta foi guardada; traz o conversation_id), tool (cada ferramenta que a IA usa), ping (a cada 10 s), done (o mesmo { data, effects } do modo normal) ou error. Sem conversation_id, abre uma conversa nova, com o Sigo ou com a persona de persona_id (GET /api/personas). voice=true pede resposta curta, boa para ouvir, e a resposta traz reply.speech (frases com fonemas para a voz do aparelho). attachment_ids anexa arquivos enviados antes em /api/assistant/attachments (content pode ficar vazio); com a IA ligada, ela lê fotos, PDFs e arquivos de texto. interrupt=true, junto com conversation_id, para a resposta que ainda vinha nessa conversa: a pessoa falou por cima, e o modelo atende uma mensagem por vez. A interrompida termina com o erro interrupted e não fica na conversa, a não ser que já tenha criado ou marcado algo. Só fechar a conexão não interrompe: a resposta termina e fica guardada. A resposta diz quem respondeu (brain: ai ou local), quais ferramentas foram usadas e o que foi criado (lembretes, notas).

```bash
curl -s -X POST "$BASE/api/assistant/messages" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"content":"Me lembra de ligar pro dentista amanhã às 10h","conversation_id":null,"persona_id":null,"voice":false,"attachment_ids":[],"interrupt":false}'
```

**GET /api/assistant/offline** — O que o Companion guarda no aparelho para funcionar sem internet: hoje e os próximos 6 dias (hábitos que vencem, os já feitos e a rotina), lembretes pendentes e próximas ações das metas. Cada hábito traz em said os jeitos de dizer que fez, em inglês e em português; untaught diz quantos ainda não têm.

```bash
curl -s "$BASE/api/assistant/offline" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/assistant/offline** — Recebe o que a pessoa fez sem internet: hábito feito num dia (até 7 dias atrás) ou lembrete novo, com a hora em que ela disse (said_at, em ms), de onde se conta o "tomorrow at 9". O id é de quem manda: mandar a mesma mudança de novo não repete. Cada uma volta como applied, already (já estava feito) ou refused (hábito arquivado, dia antigo demais ou formato errado), junto com a cópia atualizada. Dia que já fechou ganha o hábito no histórico, mas a sequência não é refeita.

```bash
curl -s -X POST "$BASE/api/assistant/offline" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"changes":[{"id":"aparelho-0001","type":"habit","habit_id":"ID_DO_HABITO","day":"2026-12-31"},{"id":"aparelho-0002","type":"reminder","text":"Call my mom tomorrow at 9","said_at":1798740000000}]}'
```

**POST /api/assistant/offline/phrases** — Prepara, com a IA, os jeitos de dizer, em inglês e em português, os hábitos que ainda não têm (untaught). Uma chamada ao modelo para todos; sem nenhum faltando, ou sem IA, não faz nada.

```bash
curl -s -X POST "$BASE/api/assistant/offline/phrases" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{}'
```

**POST /api/assistant/attachments** — Envia um arquivo (até 4 MB; o app reduz fotos antes de enviar) para anexar numa mensagem: corpo binário, com Content-Type do arquivo e o nome em X-Filename. Devolve o id para usar em attachment_ids. Ex.: curl --data-binary @foto.jpg -H "Content-Type: image/jpeg" -H "X-Filename: foto.jpg".

```bash
curl -s -X POST "$BASE/api/assistant/attachments" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: image/jpeg' -H 'X-Filename: foto.jpg' \
  --data-binary @foto.jpg
```

**POST /api/assistant/transcribe** — Escanear: transcreve fotos ou PDFs de páginas (caderno, papel, print), enviados antes em /api/assistant/attachments, e devolve o texto sem gravar nada. kind: note (Markdown, com título sugerido) ou diary (texto simples, sem título). Precisa da IA ligada. Os anexos são apagados depois da leitura. Para guardar: POST /api/notes ou PUT /api/diary/:day.

```bash
curl -s -X POST "$BASE/api/assistant/transcribe" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"attachment_ids":["ID_DO_ANEXO"],"kind":"note"}'
```

**GET /api/assistant/tools** — Ferramentas que o assistente usa, com parâmetros em JSON Schema (formato de "tool use"). Só aparecem as dos módulos ligados.

```bash
curl -s "$BASE/api/assistant/tools" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/assistant/tools/:name** — Executa uma ferramenta direto. Ex.: /api/assistant/tools/search_notes com {"query":"entrevista"}.

```bash
curl -s -X POST "$BASE/api/assistant/tools/search_notes" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"query":"entrevista"}'
```

## Lembretes

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/reminders` | Lembretes. status: pending (padrão), done ou all. due=1 traz só os que já venceram e ainda não foram avisados (o app usa para notificar). |
| `POST` | `/api/reminders` | Cria um lembrete. Mande due_at (ISO) ou "when" em português ("amanhã às 10h", "daqui a 20 minutos"). A data também pode vir dentro do texto. |
| `PATCH` | `/api/reminders/:id` | Edita texto ou horário (due_at ISO, when em português, ou due_at null para tirar a hora). |
| `POST` | `/api/reminders/:id/done` | Marca como feito. |
| `POST` | `/api/reminders/:id/undone` | Volta para pendente. |
| `POST` | `/api/reminders/:id/notified` | Registra que o app já avisou (evita aviso repetido em outro aparelho). |
| `POST` | `/api/reminders/:id/snooze` | Adia: minutes (padrão 10) a partir de agora. |
| `DELETE` | `/api/reminders/:id` | Apaga o lembrete. |

**GET /api/reminders** — Lembretes. status: pending (padrão), done ou all. due=1 traz só os que já venceram e ainda não foram avisados (o app usa para notificar).

```bash
curl -s "$BASE/api/reminders" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/reminders** — Cria um lembrete. Mande due_at (ISO) ou "when" em português ("amanhã às 10h", "daqui a 20 minutos"). A data também pode vir dentro do texto.

```bash
curl -s -X POST "$BASE/api/reminders" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"text":"Pagar a fatura","when":"dia 15 às 9h"}'
```

**PATCH /api/reminders/:id** — Edita texto ou horário (due_at ISO, when em português, ou due_at null para tirar a hora).

```bash
curl -s -X PATCH "$BASE/api/reminders/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"when":"sexta às 18h"}'
```

**POST /api/reminders/:id/done** — Marca como feito.

```bash
curl -s -X POST "$BASE/api/reminders/ID/done" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/reminders/:id/undone** — Volta para pendente.

```bash
curl -s -X POST "$BASE/api/reminders/ID/undone" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/reminders/:id/notified** — Registra que o app já avisou (evita aviso repetido em outro aparelho).

```bash
curl -s -X POST "$BASE/api/reminders/ID/notified" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/reminders/:id/snooze** — Adia: minutes (padrão 10) a partir de agora.

```bash
curl -s -X POST "$BASE/api/reminders/ID/snooze" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"minutes":10}'
```

**DELETE /api/reminders/:id** — Apaga o lembrete.

```bash
curl -s -X DELETE "$BASE/api/reminders/ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Dados (backup, demo, reset)

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/export` | Exporta todos os seus dados em JSON (backup). Se houver notas no cofre, precisa do cofre aberto (POST /api/notes/vault/unlock), porque o backup leva o conteúdo delas. |
| `POST` | `/api/import` | Restaura um backup gerado por GET /api/export. Substitui tudo. |
| `DELETE` | `/api/data` | Apaga todos os seus registros (a conta continua). Sem volta. |
| `POST` | `/api/demo` | Substitui seus dados por 34 dias de dados de exemplo (para explorar o app). |
| `POST` | `/api/onboarding` | Configuração inicial: quem a pessoa é (identity), a primeira meta (goal), conjunto de módulos (preset), vícios a rastrear e hábitos para começar. Todos opcionais. |

**GET /api/export** — Exporta todos os seus dados em JSON (backup). Se houver notas no cofre, precisa do cofre aberto (POST /api/notes/vault/unlock), porque o backup leva o conteúdo delas.

```bash
curl -s "$BASE/api/export" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/import** — Restaura um backup gerado por GET /api/export. Substitui tudo.

```bash
curl -s -X POST "$BASE/api/import" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"tables":{},"settings":{}}'
```

**DELETE /api/data** — Apaga todos os seus registros (a conta continua). Sem volta.

```bash
curl -s -X DELETE "$BASE/api/data" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/demo** — Substitui seus dados por 34 dias de dados de exemplo (para explorar o app).

```bash
curl -s -X POST "$BASE/api/demo" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/onboarding** — Configuração inicial: quem a pessoa é (identity), a primeira meta (goal), conjunto de módulos (preset), vícios a rastrear e hábitos para começar. Todos opcionais.

```bash
curl -s -X POST "$BASE/api/onboarding" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"identity":{"who_i_am":"Alguém presente e que cumpre o que promete","i_sustain":[{"title":"Para minha família","items":["Família","Saúde"]}]},"goal":{"title":"Dormir melhor","area":"health","why":"Ter energia para quem eu amo"},"preset":"balanced","vices":["Scroll infinito"],"habits":[{"label":"Meditar 10 min","frequency":"daily"}]}'
```

## Personas

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/personas` | Personas do assistente, com as fontes (notas, pastas, tags) e o tamanho da base de conhecimento: knowledge.mode é inline (as notas vão inteiras para a IA) ou search (passaram do espaço e a IA busca nelas). O Sigo (assistente do app) é a padrão e não aparece aqui. |
| `GET` | `/api/personas/templates` | Modelos prontos (professor, personal trainer, engenheiro de IA) com o prompt e as notas sugeridas (as que têm no título, na pasta ou nas tags palavras do tema). |
| `POST` | `/api/personas/preview` | Quais notas entrariam com estas fontes, quantos tokens ocupam e se cabem inteiras (mode inline) ou vão por busca (mode search). Notas com a tag privada nunca entram (private_skipped conta quantas ficaram de fora). Não grava nada. |
| `GET` | `/api/personas/:id` | Uma persona completa: prompt, fontes e a lista das notas que entram. |
| `POST` | `/api/personas` | Cria uma persona. name e prompt (o prompt do sistema dela); icon é um emoji. sources liga notas como base de conhecimento: kind note (value = id da nota), folder (a pasta e as subpastas) ou tag. Com template (professor, personal ou engenheiro), o que faltar vem do modelo, e sem sources entram as notas sugeridas. |
| `PATCH` | `/api/personas/:id` | Edita nome, ícone, prompt ou fontes (sources substitui a lista inteira). Vale a partir da próxima mensagem, inclusive nas conversas já abertas. |
| `DELETE` | `/api/personas/:id` | Apaga a persona (as notas não mudam). As conversas com ela continuam no histórico, só para leitura. |

**GET /api/personas** — Personas do assistente, com as fontes (notas, pastas, tags) e o tamanho da base de conhecimento: knowledge.mode é inline (as notas vão inteiras para a IA) ou search (passaram do espaço e a IA busca nelas). O Sigo (assistente do app) é a padrão e não aparece aqui.

```bash
curl -s "$BASE/api/personas" \
  -H "Authorization: Bearer $TOKEN"
```

**GET /api/personas/templates** — Modelos prontos (professor, personal trainer, engenheiro de IA) com o prompt e as notas sugeridas (as que têm no título, na pasta ou nas tags palavras do tema).

```bash
curl -s "$BASE/api/personas/templates" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/personas/preview** — Quais notas entrariam com estas fontes, quantos tokens ocupam e se cabem inteiras (mode inline) ou vão por busca (mode search). Notas com a tag privada nunca entram (private_skipped conta quantas ficaram de fora). Não grava nada.

```bash
curl -s -X POST "$BASE/api/personas/preview" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"sources":[{"kind":"folder","value":"Saúde/Treino"},{"kind":"tag","value":"dieta"},{"kind":"note","value":"ID_DA_NOTA"}]}'
```

**GET /api/personas/:id** — Uma persona completa: prompt, fontes e a lista das notas que entram.

```bash
curl -s "$BASE/api/personas/ID" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/personas** — Cria uma persona. name e prompt (o prompt do sistema dela); icon é um emoji. sources liga notas como base de conhecimento: kind note (value = id da nota), folder (a pasta e as subpastas) ou tag. Com template (professor, personal ou engenheiro), o que faltar vem do modelo, e sem sources entram as notas sugeridas.

```bash
curl -s -X POST "$BASE/api/personas" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Personal trainer","icon":"🏋️","prompt":"Você é meu personal trainer…","sources":[{"kind":"folder","value":"Saúde/Treino"},{"kind":"tag","value":"dieta"},{"kind":"note","value":"ID_DA_NOTA"}],"template":null}'
```

**PATCH /api/personas/:id** — Edita nome, ícone, prompt ou fontes (sources substitui a lista inteira). Vale a partir da próxima mensagem, inclusive nas conversas já abertas.

```bash
curl -s -X PATCH "$BASE/api/personas/ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"Você é meu personal trainer…","sources":[{"kind":"folder","value":"Saúde/Treino"},{"kind":"tag","value":"dieta"},{"kind":"note","value":"ID_DA_NOTA"}]}'
```

**DELETE /api/personas/:id** — Apaga a persona (as notas não mudam). As conversas com ela continuam no histórico, só para leitura.

```bash
curl -s -X DELETE "$BASE/api/personas/ID" \
  -H "Authorization: Bearer $TOKEN"
```

## Voice

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/api/voice` | Como a voz funciona: modelos que rodam no aparelho (com tamanho do download), quanto já está guardado no servidor e se o conversor de fonemas está pronto. |
| `POST` | `/api/voice/phonemize` | Texto (pode ser Markdown) → frases prontas para falar, com os fonemas de cada uma na língua do app. Ou "texts" para converter várias frases já separadas. |

**GET /api/voice** — Como a voz funciona: modelos que rodam no aparelho (com tamanho do download), quanto já está guardado no servidor e se o conversor de fonemas está pronto.

```bash
curl -s "$BASE/api/voice" \
  -H "Authorization: Bearer $TOKEN"
```

**POST /api/voice/phonemize** — Texto (pode ser Markdown) → frases prontas para falar, com os fonemas de cada uma na língua do app. Ou "texts" para converter várias frases já separadas.

```bash
curl -s -X POST "$BASE/api/voice/phonemize" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"text":"Bom dia! Você tem 3 lembretes hoje, o primeiro às 9h."}'
```

