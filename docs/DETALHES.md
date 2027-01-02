# Detalhes por assunto

O que não dá para adivinhar lendo o código, para quem vai mexer em cada parte. O mapa geral está no [AGENTS.md](../AGENTS.md); leia aqui só a seção que interessa.

## Nome e marca

O app se chama **Sigo** ("eu sigo"; em inglês soa como *see·go*: ver e ir). É masculino: "o Sigo", "do Sigo". O nome visível está nos textos do app (`frontend/src/app`), no `index.html` e nos manifests; os da IA e dos e-mails, em `backend/src/ai/` e `http/mailer.ts`. O remetente dos e-mails ainda está como "Forja <...>" no SSM, e o `mailer.ts` troca por Sigo na hora de enviar.

O ícone é um ponto, um caminho em S e uma seta: laranja sobre fundo escuro no ícone instalado e na aba, e na cor do tema (branca, de fábrica) dentro das telas. Arquivos: `sigo` em `ui/icon/icons.ts`, `public/favicon.svg` e os PNGs (`icon-192`, `icon-512`, `icon-maskable-512`, `apple-touch-icon`). A palavra de ativação da voz é "Sigo" (`src/voice/wake-word.ts`).

## Menu, tour e prelúdio

A barra lateral é uma escada fixa, do porquê ao dia a dia (`NAV_LADDER` em `model/navigation.ts`). A mesma ordem se repete no tour (`layout/tour/tour-stops.ts`) e no guia da IA (`ai/guide.ts`): mudou um, mude os três. O chat não é tela: é a barra "Fale com o Sigo" do Início (`screens/dashboard/home-chat/`), e `#/assistant` abre o Início com ela aberta.

O mapa "Como o Sigo se conecta" aparece logo depois do login (`layout/prelude/`). Módulo novo que soma XP ou alimenta as metas ganha uma caixa e uma ligação em `system-map.data.ts`.

Endereços e ids antigos em português (`#/financas`, módulo `financas`) continuam aceitos.

## IA

- **Entender com erro.** A pessoa digita errado, e a voz vem sem vírgula e com palavras trocadas. As regras estão em `UNDERSTAND_RULES` (`backend/src/ai/roles/role.ts`) e valem para o Sigo e para as personas: ler pela conversa, trocar a palavra estranha pela que soa parecida e, na dúvida, perguntar em vez de criar. Resposta vazia ou cortada é pedida de novo uma vez; se falhar, ele diz que não conseguiu, nunca "Pronto".
- **Quando a pessoa não está bem.** As regras estão em `careRules` (`backend/src/ai/care.ts`) e valem para o Sigo e para as personas. Elas não bastam: modelo esquece, e a IA cai. Por isso, frase clara de quem quer morrer ou se machucar (`inDanger`, nas duas línguas) garante o telefone no fim da resposta e pula as segundas chamadas de conferência. Sem a IA, `careAnswer` vem antes de qualquer outra resposta; o que é menos claro (`maybeUnwell`), ou o resto de uma conversa em que já foi claro, recebe `careNotice` no lugar do aviso de crédito. Testado com o Qwen4 em 27/12/2026: pergunta direto, passa o contato, continua na conversa e não confunde "me matando de trabalhar".
- O raciocínio conta dentro de `max_tokens`, por isso toda chamada ganha uma folga (`REASONING_ROOM`). O Qwen4 local aceita desligar (`none`); o Muse Glimmer 1.5, não.
- `ai/context.ts` estima ~3,2 caracteres por token (~2% acima do que o OpenRouter conta). O resumo da conversa guarda só o que foi conversado, nunca dados do app: com dados, a IA respondia do resumo em vez de consultar.
- As mensagens do histórico levam um carimbo `[data hora]` depois de pausas de mais de 30 min. `unstamp` tira o carimbo se a IA o imitar.
- Para testar o resumo sem gastar muito, suba o servidor com `FORJA_LLM_CONTEXT=10000`; a resposta traz `context.prompt_tokens` e `context.compacted`.
- O roteiro do dia (`ai/day-plan.ts`) sai dos dados de Checklist, Metas, Rotina e Diário. `POST /api/assistant/roteiro/start` abre o dia uma vez, sem chamar a IA.
- Fotos e PDFs vão direto para a IA: o app não faz OCR.
- `web-search.ts` pesquisa numa chamada à parte, só com a frase da busca, e usa os trechos das páginas (`annotations`), não a resposta. Com a ferramenta do OpenRouter direto na conversa, o texto vinha com "Vou pesquisar na web…" na frente, e no modo voz isso seria falado. O plugin `web` do OpenRouter está marcado para sair: não use.

## Personas

> **Desligado desde 01/01/2027**, por decisão do dono: fora da tela, com o código no lugar. Procure por `PERSONAS DESLIGADAS`.

Prompt próprio e notas ligadas (nota, pasta ou tag) como base de conhecimento, sem as ferramentas do app e sem o cérebro local. As notas vão inteiras até 40% do limite de contexto; passando disso, por `consultar_notas`, e a resposta dada sem leitura é conferida, porque o modelo inventa o conteúdo pelo título. A persona fica presa à conversa (`chat_conversations.persona_id`): apagada, a conversa vira só leitura. Os modelos prontos ficam em `modules/personas/persona-templates.ts`.

## Entrar com biometria (passkey)

Serve só para entrar: nada pede a digital ao abrir o app já logado, e o cofre continua na senha. O navegador fala com o aparelho (`app/core/passkey.ts`); o servidor confere em `http/webauthn.ts`, sem biblioteca.

- A passkey fica presa ao host de `FORJA_PUBLIC_URL`. No computador, abra por `localhost`: em `127.0.0.1` ou pelo IP da rede o navegador recusa.
- O desafio não é gravado: leva a hora e um selo do servidor (`sharedSecret`, no DynamoDB em `S#passkeys`), vale 5 minutos e não entra duas vezes (`last_challenge_at`). Pedir um desafio é livre, então não pode custar gravação.
- No modo `dynamo`, o dono sai do `passkey_id` do corpo (`P#` no diretório), como o login faz com `email`.
- "Esqueci a senha" apaga as passkeys da conta, junto com as sessões. Elas não vão no backup.
- Para testar sem aparelho: o Chrome tem um leitor virtual (DevTools → WebAuthn, ou `WebAuthn.addVirtualAuthenticator`, como em `frontend/test/ui.py`).

## Notas no cofre

Abre com a senha do login, só em sessão de login (`api_tokens.vault_until`), nunca por token de API, e tranca depois de 10 minutos sem uso. Quem confere é `modules/notes/vault.service.ts` (`isVaultOpen`, `requireVault`). O backup leva o cofre, então só sai com ele aberto.

## Fotos (`GET /media/:id`)

A conta roda no máximo 10 Lambdas ao mesmo tempo, e cada foto é uma chamada. Na AWS a foto sai pelo caminho curto (`mediaShortcut` em `db/dynamo.ts`: dono pelo `M#`, bytes pelo `B#`, sem carregar os dados da pessoa). Erro ou bytes vazios respondem com `Cache-Control: no-store`; o cache de um ano é só para a foto certa.

## Backup

O `.zip` é montado e lido no navegador (`core/zip.ts`, `core/backup-files.ts`, `service/backup.service.ts`). Quem restaura é o `backup.json` (o mesmo JSON de `GET /api/export` → `POST /api/import`); as `.md` em `notas/` são só a cópia legível. Tabela nova em `USER_TABLES` (`db/tables.ts`) entra sozinha.

## Extensões e o login dos outros apps

O Sigo Companion e o Teacher têm repositório, publicação e endereço próprios. O catálogo está em `game/extensions.ts`, e `settings.extensions` guarda só o que a pessoa mudou: sem escolha, a extensão vem adicionada.

- **Entrar:** o app sorteia um segredo e manda a pessoa para `#/connect`; o Sigo a devolve com um código que vale 2 minutos, uma vez, e só com aquele segredo (`modules/auth/app-login.service.ts`). O código vai depois do `#`, então não chega a servidor nem a log.
- **Token do Companion:** `api_tokens.kind = 'app'`, 30 dias. Só alcança as rotas com `apps: ['companion']`: conversar, falar, anexar arquivo, ler a lista de personas (criar e editar, só no Sigo) e trocar o que é preciso para funcionar sem internet. Redefinir a senha pelo e-mail o derruba, junto com as sessões; trocar no Perfil, não.
- **Companion sem internet** (`modules/assistant/offline.service.ts`): `GET /api/assistant/offline` manda hoje e mais 6 dias, para atravessar a meia-noite; `POST` recebe a fila. O id de cada mudança vem do aparelho, e o do lembrete é derivado dele: mandar de novo não repete. "tomorrow at 9" conta de `said_at`, a hora em que a pessoa disse. Dia fechado ganha o hábito e o XP dele, sem refazer a sequência (`setDoneOn`), até 7 dias atrás. Entender a frase é todo do Companion, no aparelho: para achar "Passear com o cachorro" em "took the dog out", a IA escreve antes os jeitos de dizer cada hábito, em inglês e em português (`habits.said`, uma vez por nome, 6 por chamada). Ele pede isso quando a pessoa sai da tela, porque o modelo atende um por vez.
- **CORS:** só para o endereço de quem usa a API, tirado de `FORJA_APP_COMPANION_URL`.
- **`/companion.html`:** era onde o Companion morava. Hoje redireciona para o endereço novo.

## Idiomas

**Na tela** (`core/i18n/`): o código é escrito em português. A escolha fica na conta (`settings.language`) e em cada navegador (`forja.lang`); ao receber os dados da pessoa, `languageStep` decide qual das duas muda. Em inglês, o `Translator` troca os nós de texto e os atributos `placeholder`, `title`, `aria-label` e `alt` pelo dicionário, que só é baixado nesse caso. No dicionário, `#` é qualquer número e `{}` é qualquer texto (`Hábito criado: {} = Habit created: {}`); frases compostas com " · ", ". " e ": " são traduzidas parte por parte. Texto fora da tela (voz, área de transferência) usa `t('texto')`, e datas usam `LOCALE`.

**No servidor** (`lib/lang.ts`): o app manda `x-lang: pt|en` em toda chamada, e qualquer parte lê com `isEn()` ou `tr('pt', 'en')`. Os dados de exemplo nascem em português e são traduzidos por `seed/texts.en.json`; as quests prontas têm uma lista por língua, na mesma ordem; as datas faladas entendem as duas línguas (12/25 é mês/dia só em inglês). A IA recebe as mesmas instruções, com um bloco no topo mandando responder em inglês.

## Service worker

Rede primeiro; o cache é só a reserva sem internet (`public/sw.js`). Na instalação ele guarda os arquivos de todas as telas. O build grava nele a versão, então cada publicação tem o seu cache e apaga o anterior. Não guarda nada de `/ai/`. Um app aberto que pede uma tela de uma versão antiga recarrega sozinho (`app.config.ts`).

## Testes do frontend

`npm run test:unit` protege os downloads dos modelos de voz no Safari: sem credenciais e sem cabeçalhos extras (`workers/model-fetch.ts`). `test/ui.py` usa o app como uma pessoa: cadastro, todas as telas no computador e no celular, as ações principais conferidas na API e os textos que ficaram sem inglês.
