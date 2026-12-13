# Guia do Forja

Como o sistema funciona por dentro: a cadeia de metas, as regras de XP, as notas, os vídeos e os Shorts. Para cada rota da API com exemplo em curl, veja [API.md](API.md).

## O sistema em cadeia

```
Identidade (quem sou, o que sustento, o que rejeito)
   └─ orienta → Metas (área, por quê, prazo, métrica)
                  └─ Plano de ação (dificuldades, benefícios de curto e médio prazo,
                     "se acontecer X, farei Y", como vou me sentir ao concluir)
                       ├─ Ações (o quê, como, quando) ──→ blocos na Rotina
                       └─ Hábitos que sustentam a meta ──→ Checklist do dia
Semana: até 3 metas prioritárias + revisão (o que avançou / travou / ajustar)
Vision board: ilustra as metas, um quadro por ano, legenda em cada imagem
Notas: textos livres ligados a qualquer item acima (e entre si, com [[Título]])
```

Essa cadeia veio das premissas do repositório vida-pessoal: identidade e metas formam o eixo de direção, e o resto é execução e consulta.

## Módulos

O app tem um **núcleo sempre ligado** (Início, Checklist, Metas, Rotina e Perfil) e **extensões** que cada pessoa liga ou desliga em **Perfil → Módulos**: Assistente, Diário, Notas, Quests, Vícios, Canalização, Egos, Desafios, Treinos, Finanças, Calendário, Vision board e Vídeos.

- Desligar um módulo tira a tela do menu e do Início e pausa as regras dele (Diário desligado não tira XP por dia sem diário). Os dados ficam guardados e voltam quando você religar.
- Três conjuntos prontos: **Essencial** (núcleo + diário, treinos e assistente), **Equilibrado** e **Completo**. Quem cria conta escolhe um no começo.
- Na barra lateral do computador, as extensões ligadas aparecem enquanto couberem na altura da janela; o que não couber fica no menu **Mais**.
- **Tour pelo app** (menu **Mais → Tour pelo app**): percorre só as telas ligadas, na ordem em que o sistema funciona (do porquê ao dia a dia), e destaca onde clicar para chegar em cada uma. As setas do teclado avançam e voltam; Esc sai.
- Pela API: `GET /api/modules`, `PUT /api/modules/:id {"enabled":false}` ou `PATCH /api/modules {"preset":"essential"}`. As rotas de um módulo desligado continuam respondendo (só o assistente avisa que está desligado).

## Assistente (chat e voz)

Tela **Assistente**: um chat que consulta seus dados e faz coisas por você. Funciona **sem IA** por enquanto: um cérebro local entende frases comuns em português.

- Perguntas: "como está meu dia?", "o que falta no checklist?", "minhas metas de carreira", "como está a meta da casa?", "próximas ações", "minha rotina de segunda", "o que eu escrevi sobre entrevistas?", "quanto gastei este mês?", "meu nível".
- Ações: "fiz o rito da manhã" (marca o hábito e dá XP), "me lembra de pagar a fatura dia 15 às 9h", "anota uma ideia: …" (vira nota na pasta Ideias), "diário: …".
- **Modo voz**: ele ouve, responde em voz alta e volta a ouvir sozinho. Diga "encerrar" para sair. No celular instalado, segure o ícone e escolha "Assistente por voz".
- Notas com a tag `privada` não aparecem nas buscas do assistente nem são lidas no modo voz; só abrem pedindo o título exato. A migração marca assim as notas de Reflexões.

**Anexos**: clipe no campo de mensagem, arrastar e soltar no chat ou colar uma imagem (até 10 arquivos de 20 MB). Ficam guardados na conversa; sem IA o assistente só confirma o recebimento, e uma IA multimodal plugada depois recebe os mesmos arquivos. Por curl: `POST /api/assistant/attachments` com o arquivo no corpo (`--data-binary @foto.jpg`, `Content-Type` e `X-Filename`) e depois `attachment_ids` em `/api/assistant/messages`.

Conversas e Lembretes ficam nos botões dos cantos do topo e abrem de lado, para o chat ocupar a tela.

**Lembretes** entendem datas faladas: "amanhã às 10h", "sexta de manhã", "dia 15", "18/12 às 14h30", "daqui a 20 minutos". Aparecem no Início e na tela do assistente e avisam com som, aviso na tela e notificação **enquanto o app está aberto** (em segundo plano, o navegador não garante o aviso).

**Para plugar uma IA depois:** as ferramentas do assistente estão em `backend/server/agent/tools.js`, cada uma com nome, descrição e parâmetros em JSON Schema, o formato de "tool use" dos modelos. Um cérebro novo recebe a mensagem, manda `tools.definitions(u)` para o modelo e executa o que ele pedir com `tools.run(...)`; basta trocar o `brain-local` em `routes/assistant.js`. As mesmas ferramentas já funcionam por curl: `GET /api/assistant/tools` e `POST /api/assistant/tools/:nome`.

## No celular (instalar como app)

1. No Mac, rode `npm run start:rede`. Ele mostra um endereço tipo `http://192.168.0.12:3000`.
2. No celular, no mesmo Wi-Fi, abra esse endereço e entre na sua conta.
3. Menu **Mais → Instalar como app** mostra o passo a passo: no iPhone, Safari → Compartilhar → Adicionar à Tela de Início; no Android, Chrome → ⋮ → Instalar app.

O que muda com **https**: o iPhone instala mesmo em http, mas o Android só oferece "Instalar app", e os dois só liberam o **microfone do modo voz**, em https (ou localhost). Para ter https sem configurar certificado, use um túnel seguro até o seu Mac, por exemplo `tailscale serve 3000` (Tailscale, só seus aparelhos) ou `cloudflared tunnel --url http://localhost:3000` (Cloudflare; gera um link público, então mantenha uma senha forte). Abrir na rede expõe o app aos aparelhos do Wi-Fi: todas as rotas pedem login, mas não use `start:rede` em Wi-Fi público.

## Regras de XP

As regras ficam no servidor (`backend/server/engine.js`, também em `GET /api/rules`). O app e um agente via API seguem exatamente as mesmas.

| Ganha | XP | Perde | XP |
|---|---|---|---|
| Hábito marcado | +5 | Recaída | −20 (revisar em até 24h devolve +10) |
| Combo do dia (checklist completo) | +10 | Dia com checklist incompleto | −15 |
| Diário escrito no dia | +10 | Sequência zerada sem escudo | −20 |
| Reflexão dos egos | +10 | Dia sem diário | −5 |
| Primeira canalização do dia | +20 | Quest abandonada | −10 |
| Treino registrado | +15 | | |
| Quest: fácil / normal / difícil / lendária | +10 / 20 / 40 / 100 | **Teto de perda** | **40 por dia** |
| Ação de meta concluída | +10 | | |
| Meta alcançada | +50 | | |
| Revisão semanal | +20 | | |
| Dia de desafio / desafio concluído | +10 / +60 | | |

- **Níveis:** do nível L para o L+1 são `50 + (L−1) × 25` XP. Faixas: Bronze (1), Prata (10), Ouro (20), Platina (30).
- **Prestígio:** no nível 30 dá para voltar ao 1 com uma estrela (até 3).
- **Escudos:** 1 a cada 7 dias seguidos de checklist completo, no máximo 2. Um escudo segura a sequência num dia incompleto.
- **Virada do dia:** na primeira requisição depois da meia-noite (no fuso do usuário), o servidor fecha os dias que passaram, aplica as penalidades, conta a sequência e gasta ou ganha escudos. Não precisa de cron.

## Notas

Notas são textos livres em Markdown, independentes do diário: o diário é um registro por dia, e as notas são documentos que você reabre e edita.

- **Organização:** pasta, tags e fixar no topo.
- **Ligações entre notas:** escreva `[[Título]]` no texto. A outra nota mostra a primeira em "Mencionada em".
- **Ligações com o sistema:** "Ligar a…" conecta a nota a metas, ações, hábitos, blocos da rotina, quests, vícios, vision board ou outras notas. A meta passa a mostrar as notas ligadas a ela.
- **Mapa:** a aba Mapa desenha um grafo com as notas e tudo que está ligado a elas. Linha cheia é ligação; tracejada é citação `[[…]]` no texto.
- **Importação:** "Importar arquivos .md" aceita vários arquivos. O pacote `backend/import/vida-pessoal` entra com um clique: pastas viram pastas, o cabeçalho `apple-note-id` é lido, e os links do Apple Notes entre as notas viram `[[Título]]`. Importar de novo atualiza as notas em vez de duplicar.
- **Para agentes:** `GET /api/notes?q=…`, `POST /api/notes`, `PUT /api/notes/{id}/links`, `GET /api/notes/graph`, `POST /api/notes/import`.

## Vídeos, Shorts e música

As três ideias vêm do projeto [foco](https://github.com/mattwdias/foco): ver só o que você escolheu, sem recomendação e sem rolagem infinita.

- **Vídeos:** só os mais recentes dos canais da sua curadoria, por categoria. Vídeo aberto some do feed; a estrela guarda nos favoritos. A busca ignora acento e caixa e usa um radical simples ("jejum" acha "jejuar").
- **Shorts:** um baralho **finito**, com os canais intercalados e os não vistos primeiro. O relógio só anda **enquanto o Short toca** (padrão 5 min). Quando zera, a aba bloqueia por um tempo (padrão 1 h). O saldo e o bloqueio ficam no servidor: valem em qualquer aparelho e não somem limpando o navegador. Ajuste em Perfil → Shorts e música.
- **Música de fundo:** vem desligada; ligue em Perfil → Shorts e música. O player abre sempre minimizado, num canto. Pausa sozinho quando um vídeo ou Short abre e volta depois. Troque a música colando qualquer link do YouTube (o vídeo precisa permitir tocar fora do site).
- **Atualizar:** busca vídeos e Shorts pelo RSS público do YouTube, sem chave de API (até 15 por canal a cada vez, acumulando no banco). Os Shorts vêm da playlist de Shorts do canal ou, se ela não existir, por eliminação: feed do canal menos vídeos longos e lives. O YouTube costuma bloquear IPs de datacenter, então rode o servidor no seu computador.
- **Adicionar canal:** use o ID que começa com `UC`. Na página do canal: ver código-fonte e procurar por `channelId`.

## Autenticação

- `POST /api/auth/register` ou `/login` devolvem um token de sessão de 30 dias.
- `POST /api/auth/tokens` cria um token de API sem validade, para agentes. Ele aparece só na resposta; o banco guarda apenas o hash SHA-256.
- Envie `Authorization: Bearer <token>` (ou `X-API-Key: <token>`).
- `GET /api/auth/tokens` lista os tokens e `DELETE /api/auth/tokens/{id}` revoga.

## Convenções da API

- JSON em snake_case. Dias em `YYYY-MM-DD` no fuso do usuário; horários em `HH:MM`.
- `GET` devolve o recurso direto. Escritas devolvem `{ data, effects }`.
- Erros: `{ "error": { "code", "message" } }`, com 400 (validação), 401 (token), 404 (não encontrado) e 409 (conflito).
- `GET /api/dashboard` é a melhor primeira chamada: resume o dia inteiro num JSON só.
