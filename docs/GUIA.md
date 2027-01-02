# Guia do Sigo

Como o sistema funciona por dentro: a cadeia de metas, as regras de XP, as notas, os vídeos e os Shorts. Para cada rota da API com exemplo em curl, veja [API.md](API.md).

## O sistema em cadeia

```
1. Quem eu sou      Identidade + Valores e princípios (o que sustento, em grupos, o que rejeito)
2. O que eu quero   Metas (área, por quê, prazo, métrica) + Vision board (as metas em imagens, um quadro por ano)
3. Como eu chego    Plano de ação de cada meta (dificuldades, benefícios de curto e médio prazo,
                    "se acontecer X, farei Y", como vou me sentir ao concluir)
                       ├─ Ações (o quê, como, quando) ──→ blocos na Rotina
                       └─ Hábitos que sustentam a meta ──→ checklist do dia
4. O que eu repito  Rotina (blocos de horário) + Hábitos (o checklist do dia e os vícios a largar)

Semana: até 3 metas prioritárias + revisão (como eu estou, isso ainda é o que eu quero,
        o que avançou / travou / ajustar) ──→ volta para Quem eu sou
Notas: textos livres ligados a qualquer item acima (e entre si, com [[Título]])
```

Essa cadeia veio das premissas do repositório vida-pessoal: identidade e metas formam o eixo de direção, e o resto é execução e consulta.

## Módulos

O app tem um **núcleo sempre ligado** (Início, Identidade, Metas, Vision board, Rotina, Hábitos e Perfil) e **extensões** que cada pessoa liga ou desliga em **Perfil → Módulos**: Assistente, Diário, Notas, Autocontrole, Desafios, Treinos, Finanças e Vídeos.

Algumas telas juntam outras em **abas** no topo: **Início** (Hoje e Histórico), **Hábitos** (Do dia, Vícios e Egos) e **Desafios** (30 dias e Quests, que se chama Missões com a [gamificação](#gamificação) desligada). Cada aba continua com o seu endereço (`#/calendar`, `#/vices`, `#/egos`, `#/quests`) e as suas rotas na API. Histórico está sempre ligado e Quests segue Desafios. **Vícios**, **Egos** e o botão **Fluir** ligam e desligam juntos, pelo módulo **Autocontrole**; sem ele, Hábitos fica só com o checklist. Quem tinha só uma das partes ligada (Quests, por exemplo) continua vendo a tela inteira.

- Desligar um módulo tira a tela do menu e do Início e pausa as regras dele (Diário desligado não tira XP por dia sem diário). Os dados ficam guardados e voltam quando você religar.
- Três conjuntos prontos: **Essencial** (núcleo + diário, treinos, finanças e assistente), **Equilibrado** e **Completo**. Quem cria conta escolhe um no começo.
- **Primeiro acesso:** segue a ordem da cadeia. Nome → **Quem você quer ser?** (uma frase e o que importa para você) → **O que você quer para a sua vida agora?** (vira a primeira meta, com o porquê) → tamanho do app → vícios, se o conjunto tiver → hábitos. Os dois passos novos podem ser pulados.
- **Barra lateral em escada:** a ordem é fixa e conta a história do sistema, de cima para baixo, com uma divisória entre os degraus: **Início** | **Identidade** (quem eu sou) | **Metas**, **Vision board** (o que eu quero) | **Rotina**, **Hábitos** (o que eu repito) | **Diário**, **Notas** (reflexão) | **Desafios**, **Treinos** (força) | **Finanças**, **Vídeos** (recursos) | **Perfil**, embaixo. Passando o mouse, o ícone mostra o nome e o degrau. Embaixo, o **avatar** (com o nível) é o Perfil; em cima, o **Fluir**. Telas de módulos desligados somem da escada. Em janela baixa os ícones ficam menores para caber; só o que mesmo assim não couber vai para o **…**. Hábitos e Diário mostram um ponto enquanto houver algo pendente hoje.
- O **Assistente** não é uma tela: é a barra **Fale com o Sigo**, no **Início**, logo abaixo da saudação. Fechada, é só a barra (campo, **mic** do modo voz e **Enviar**). Ao mandar uma mensagem (ou tocar em Enviar com ela vazia), ela desliza para baixo e abre a conversa ali mesmo, em cima do campo, já com a resposta; a conversa continua até você tocar em **+** (nova conversa), que aparece quando há uma conversa na tela. Dá para tocar nele sem esperar a resposta: o Sigo termina e guarda na conversa antiga. A seta recolhe de volta para a barra. Quando a IA marca ou cria algo, o Início se atualiza na hora. Endereços antigos (`#/assistant`) abrem o Início com a conversa aberta.
- **Roteiro do dia:** na primeira vez do dia que você abre o chat ou o modo voz, o Sigo abre uma conversa "Roteiro de hoje" dizendo o que falta hoje nas telas de todo dia (**Hábitos**, **Metas**, **Rotina** e **Diário**, as que estiverem ligadas) e qual é o primeiro passo. No modo voz, ele fala. Diga **bora** e ele te guia um item por vez: diz o que fazer e onde, e marca ou registra o que você contar que fez ("treinei a ficha A" já registra o treino com os exercícios da ficha). **Agora não** encerra sem insistir; depois é só pedir "me guia no dia" ou "o que falta". O roteiro sai dos seus dados, em ordem de horário: hábitos do checklist, ações das metas com prazo, treino, gastos do dia, desafio, recaída a revisar (sempre, pelo prazo de 24 h), quest e, à noite, diário e Egos. Pela API: `GET /api/assistant/roteiro`.
- **Quando você não está bem:** o Sigo não é terapeuta, e sabe disso. Num dia ruim ou numa recaída, ele acolhe e segue. Se o sofrimento dura semanas, ou você tenta largar um vício e não consegue, ele sugere uma vez falar com um psicólogo ou médico (no Brasil, lembra que o SUS atende de graça). Se você disser que quer morrer ou se machucar, ele larga o resto, pergunta se você está em segurança e passa o telefone de ajuda do seu país, pelo fuso do Perfil: no Brasil, **188** (CVV) e **192** (SAMU); nos EUA, **988** e **911**. Vale por texto, por voz, com as personas e no Companion, e também quando a IA está fora do ar.
- **Tela cheia**: o botão de setas no topo da conversa cobre o app e deixa só a conversa, para focar. Esc ou o mesmo botão sai; trocar de tela também.
- **Modo voz**: o mic da barra do Início; conversa sem as mãos, explicado logo abaixo. Ao fechar, a conversa falada fica na barra. Diga "pare de falar" (ou "stop talking") para ele calar e continuar ouvindo, e "encerrar", "tchau" ou "sair" para fechar. No celular instalado, segure o ícone e escolha "Assistente por voz".
- Notas com a tag `privada` não aparecem nas buscas do assistente nem são lidas no modo voz, e também não abrem pelo título: para ler, abra a tela Notas. A migração marca assim as notas de Reflexões.

### Personas

> **Desligado desde 01/01/2027**, por decisão do dono: saíram da tela. As personas salvas e as conversas continuam guardadas. Para religar, veja `frontend/src/app/app.routes.ts`.

Além do Sigo (o assistente do app, que continua sendo o padrão), dá para conversar com **personas**: assistentes com um papel seu, como professor, personal trainer ou mentor técnico. Cada uma tem um **prompt do sistema** (quem ela é e como responde) e **notas ligadas**, que viram a base de conhecimento dela.

- **Onde:** tela **Personas** (`#/personas`), pelo chip **Personas** que aparece no começo de uma conversa nova no Assistente. Lá ficam as suas personas, o Sigo e três **modelos prontos**: **Professor** (diagnostica seu nível, ensina em micro-lições e testa antes de avançar), **Personal trainer** (treino, execução e dieta a partir das suas notas) e **Engenheiro de IA** (mentor técnico que cobra você pelos princípios do seu documento de como ser um excelente dev). **Usar modelo** abre o editor já preenchido e com as notas sugeridas (as que têm no título, na pasta ou nas tags palavras do tema, como treino, dieta ou ofício). Você confere e salva.
- **Notas:** ligue uma **pasta inteira** (com as subpastas), uma **tag** ou notas soltas: o editor lista todas as suas notas, e um toque liga ou desliga cada uma. A caixa acima filtra a lista pelo título, pela pasta, pelas tags ou pelo conteúdo. Pasta e tag valem para as notas que entrarem depois. O editor mostra quantas notas entram e quanto espaço ocupam. Se cabem (até 40% do limite da IA, ~12,8 mil tokens), elas vão **inteiras** a cada mensagem. Se passam, a IA recebe só os títulos e **busca** nas notas quando precisa. Notas com a tag `privada` **nunca** entram, nem ligadas.
- **Conversar:** no começo de uma conversa nova, em **Falar com**, escolha o Sigo ou uma persona, ou toque em **Conversar** na tela Personas. A persona fica presa à conversa: o nome e o ícone aparecem no topo e na lista de conversas, e o **+** abre outra conversa com a mesma persona. O modo voz e os anexos funcionam igual.
- **O que ela não faz:** a persona não vê nem mexe nos dados do app (metas, hábitos, lembretes…). Se você pedir, ela manda falar com o Sigo. Precisa da IA ligada. Mudar o prompt ou as notas vale a partir da próxima mensagem, inclusive nas conversas abertas. Apagar uma persona não apaga notas, e as conversas com ela ficam no histórico, só para leitura.
- **Pela API:** `GET /api/personas/templates`, `POST /api/personas` (`{"template":"personal","sources":[{"kind":"folder","value":"Saúde"}]}`), `POST /api/personas/preview` para ver quais notas entram, e `persona_id` em `POST /api/assistant/messages` para abrir a conversa com ela.

### Voz no aparelho

Ouvir e falar rodam **no seu aparelho**, dentro do navegador, sem gastar chamada de IA. Todo o resto fica com a IA (em produção, o Qwen4 num servidor próprio; veja [o servidor do modelo](../AGENTS.md#servidor-do-modelo-llm-local)): entender o pedido e usar as ferramentas. Ler fotos e PDFs só funciona com o OpenRouter. **Não há OCR no app**: fotos e arquivos vão direto para a IA. Detalhes técnicos, medições e o que falta: [VOZ.md](VOZ.md).

| Parte | Modelo | Tamanho | Onde roda |
|---|---|---|---|
| Detectar fala | Silero VAD | 2 MB | processador |
| Ouvir (transcrever) | **Rápido** (padrão): Bem-te-vi em português, Moonshine em inglês. Em português, **Com inglês** (Whisper base) entende palavras como "dashboard" e "feedback"; **Preciso** (Whisper small) é o que menos erra e o mais lento | 48 MB (Bem-te-vi), 63 MB (Moonshine), 77 a 410 MB (Whisper) | processador (WebAssembly); o Whisper também na placa de vídeo (WebGPU) |
| Saber se é você (opcional) | WeSpeaker ResNet34 | 7 MB | processador |
| Falar | Paradee 8M, uma versão do Kokoro dez vezes menor. Vozes Alex (padrão) e Dora; em inglês, Puck e Heart | 8,5 MB | processador, em qualquer aparelho |
| Texto → fonemas | eSpeak NG (pt-br) | fica no servidor | servidor do Sigo (~1 ms por frase) |

Como o modo voz se comporta:

- **Escuta o tempo todo** enquanto está aberto. Quando você para de falar (~0,6 s de silêncio), ele transcreve e responde.
- **Para de falar quando você fala.** Fale por cima e ele se cala na hora para ouvir; se ainda estava pensando, larga aquela resposta e responde ao que você disse agora. Sem fone também funciona, porque o eco da própria voz é cancelado (no Chrome a voz passa por uma conexão WebRTC local só para isso; Safari e Firefox cancelam sozinhos).
- **Palavra de ativação "Sigo"** (ligada por padrão): ele fica esperando até ouvir "Sigo", "ei Sigo" ou "ok Sigo". Você pode já emendar o pedido ("Sigo, como está meu dia?"). Depois de cada resposta fica acordado 12 segundos para você continuar sem repetir o nome. "Pode dormir" ou "obrigado" o fazem voltar a esperar. A palavra é reconhecida no próprio aparelho: nada sai dali até você chamar.
- A resposta é falada **frase a frase**: a primeira já toca enquanto as outras são geradas.
- Muletas no começo da fala não atrapalham: "espera, me lembra de beber água daqui a 10 minutos" cria o lembrete.
- **Só a minha voz** (desligado de fábrica, em Ajustes da voz): o Sigo ignora a TV e as outras pessoas. Ao ligar, você lê 4 frases curtas (uns 20 s) no lugar onde costuma usar, e no fim fala qualquer coisa para testar. Se ele deixar passar outra pessoa, escolha **Rigoroso**; se não reconhecer você, **Flexível** ou **Refazer**. Quando ignora alguém, aparece "Ouvi outra voz". Fica guardada só uma assinatura da voz (uma lista de números), só neste aparelho; o áudio não é guardado. Calibre em cada aparelho. Não é senha, e se a TV falar junto com você as palavras dela podem se misturar.
- Em **Ajustes da voz** (ícone no topo do modo voz): voz, velocidade, palavra de ativação, só a minha voz, tamanho do reconhecimento, onde ouvir e motor. "Do navegador" volta ao reconhecimento do Chrome/Safari, que manda o áudio para o Google ou a Apple e não separa a sua voz. Ele também é usado sozinho se o aparelho não conseguir rodar os modelos.
- **Não sai som?** Ao abrir, o Sigo confere se a voz sai. Se o arquivo guardado no navegador estragou, ele apaga e baixa de novo sozinho (no máximo uma vez por dia); enquanto isso, fala com a voz do navegador. Se mesmo assim ficar mudo, use **Baixar a voz de novo**, no fim dos Ajustes da voz: começa do zero, sem perder os ajustes nem a calibragem.

**Celular fraco** (iPhone SE, 11, 13 e parecidos, iPad, Android com menos de 8 GB): usa os mesmos modelos leves dos outros aparelhos, mas não oferece os pesados (o **Preciso** e a placa de vídeo), para o Safari não fechar a página por falta de memória. Se a página fechar sozinha com a voz ligada, na próxima vez ele abre uma versão mais leve, com a voz do próprio celular, e avisa.

Na primeira vez, o modo voz baixa os modelos (cerca de 60 MB em português, ou 75 MB em inglês; mais 7 MB se você ligar Só a minha voz). Rodando no seu computador, o **servidor do Sigo** baixa cada arquivo uma vez do Hugging Face e do jsDelivr, guarda em `backend/data/ai` e entrega aos aparelhos: eles não falam com serviços de fora, e o download pela rede de casa é rápido. Na AWS sem CloudFront, o aparelho baixa direto desses dois serviços. Depois disso cada aparelho guarda os modelos no próprio cache do navegador e abre na hora. O ditado (microfone no campo do chat) usa o mesmo reconhecimento, depois que o modo voz foi aberto uma vez. O microfone precisa de https ou localhost (veja "No celular").

**Velocidade:** em português, transcrever um comando curto leva ~0,3 s no processador de um Mac (com o Whisper, ~2,2 s). A voz começa logo em seguida: ela é gerada umas 20 vezes mais rápido que o tempo real, medido num Mac. Com a placa de vídeo o Whisper deve ser bem mais rápido, mas isso ainda não foi medido: nos testes, a placa de vídeo não chegou a ser usada (a causa está sendo investigada). O painel do modo voz mostra onde cada parte está rodando ("ouvido: placa de vídeo" ou "processador"); se a placa de vídeo falhar, o motivo aparece no console do navegador.

**Anexos**: clipe no campo de mensagem (aparece com a conversa aberta), arrastar e soltar no chat ou colar uma imagem (até 10 arquivos). Fotos e prints são reduzidos no aparelho antes de subir (lado maior de 1800 px), sem perder a leitura do texto; PDFs e outros arquivos vão até 4 MB, o limite de uma chamada na AWS. Com a IA ligada, ela lê fotos (PNG, JPG, WebP, GIF), PDFs com texto e arquivos de texto (.txt, .md, .csv, .json), e depois dá para pedir "cria uma nota com isso". PDF escaneado (só imagem) ainda não é lido: mande a foto da página. Sem IA, os arquivos ficam guardados na conversa e o assistente só confirma o recebimento. Por curl: `POST /api/assistant/attachments` com o arquivo no corpo (`--data-binary @foto.jpg`, `Content-Type` e `X-Filename`) e depois `attachment_ids` em `/api/assistant/messages`.

**A resposta chega aos poucos:** enquanto a IA trabalha, o indicador mostra o que ela está fazendo ("consultou finanças…", "criou lembrete…"), e a resposta entra palavra por palavra, com um fade suave (sem animação se o sistema pede menos movimento). Por baixo, `POST /api/assistant/messages` com `stream: true` responde em NDJSON, uma linha por evento, e manda um sinal a cada 10 s para a conexão não cair em respostas longas.

**Lembretes** entendem datas faladas: "amanhã às 10h", "sexta de manhã", "dia 15", "18/12 às 14h30", "daqui a 20 minutos". Os pendentes aparecem num cartão do Início (o círculo marca como feito) e avisam com som, aviso na tela e notificação **enquanto o app está aberto** (em segundo plano, o navegador não garante o aviso).

### Ligar a IA

Crie um arquivo `.env` na raiz do projeto (ele fica fora do git) e reinicie o servidor:

```bash
FORJA_AI=on                        # sem isto a IA fica desligada, mesmo com a chave
FORJA_LLM_KEY=sk-or-...            # chave do OpenRouter
FORJA_LLM_MODEL=meta/muse-glimmer-1.5 # opcional; este já é o padrão
FORJA_LLM_REASONING=low               # opcional; quanto o modelo pensa antes de responder
```

Ao subir, o terminal mostra `IA: meta/muse-glimmer-1.5 (openrouter)`, e `GET /api/assistant` responde `ai_connected: true`. Sem a chave, aparece `IA: desligada (cérebro local)`. Para trocar pelo servidor de IA próprio, basta apontar `FORJA_LLM_URL` para ele (qualquer API no formato OpenAI, com `/chat/completions` e "tool use", como vLLM, llama.cpp ou LM Studio). Nesse caso a chave é opcional, e fotos, PDFs e pesquisa na web podem não funcionar.

Como funciona (`backend/src/ai/brain.ts`):

- A IA recebe as instruções, o guia do app, a sua **situação agora** (identidade, metas, hábitos de hoje, rotina, diário, semana, nível e os próximos passos sugeridos), a conversa (com as ferramentas que cada resposta usou), os anexos, a data e o fuso. Ela chama as ferramentas que quiser, até 6 rodadas por mensagem, e cada chamada grava no banco na hora.
- **Três ferramentas para o app** (`ai/app-tools.ts`): `consultar` (hoje, metas, ações, rotina, lembretes, notas, diário, quests, vícios, treinos, finanças, lançamentos, desafios…), `criar` (lembrete, nota, diário, identidade, meta, ação, hábito, bloco da rotina, revisão da semana, quest, vício, lançamento, extrato, caixinha, treino, Fluir, desafio) e `marcar_feito` (hábito, lembrete, ação, quest). Poucas e claras de propósito: um modelo pequeno erra menos assim, e as instruções ficam curtas. Criar passa pela própria API, com o seu token, então vale a mesma validação e o mesmo XP das telas. Os campos de cada tipo vêm do resumo e do exemplo da rota no catálogo (`GET /api`). Só aparecem os tipos dos módulos ligados.
- **Pesquisa na web** (`pesquisar_web`, em `ai/web-search.ts`): para fatos do mundo (pessoas, filmes, esportes, notícias, preços), o Sigo pesquisa antes de responder em vez de chutar, e no texto termina com a fonte. Enquanto isso, a tela mostra "pesquisando na web…". Leva uns 4 s. Usa a mesma chave do OpenRouter, que cobra US$ 0,001 por pesquisa (motor Parallel) mais os tokens: menos de US$ 0,005 por pergunta. São até 2 pesquisas por mensagem e 60 por hora. Sai do servidor só a frase da pesquisa, sem e-mail, telefone, documento nem o nome completo da pessoa. Personas não pesquisam. `FORJA_LLM_WEB=off` desliga.
- **O guia** (`ai/guide.ts`): a cadeia, por onde começar, o dia a dia (manhã, durante o dia, noite, semana) e o que tem em cada tela ligada. A situação e os próximos passos são calculados a cada mensagem.
- **Limite de 32 mil tokens:** tudo o que vai para a IA numa mensagem (instruções, ferramentas, conversa, a sua mensagem e a resposta) cabe em `FORJA_LLM_CONTEXT` tokens (padrão 32000). Quando a conversa passa disso, as mensagens mais antigas viram um **resumo** feito pela própria IA (`ai/context.ts`), guardado na conversa: ficam o que você contou de si, o que pediu e decidiu, o que foi criado e o que ficou pendente. Dados do app não entram no resumo, porque mudam; a IA consulta de novo. A conversa inteira continua na tela, com um aviso na resposta em que o resumo foi feito. Hoje uma mensagem usa de 4 a 5 mil tokens com a conversa curta.
- **Antes de criar**, ela confere se já existe algo parecido (hábito, meta) e pergunta se é para criar outro.
- **Se a IA disser que fez algo sem ter chamado nenhuma ferramenta**, ou responder sobre dados (rotina, ações, finanças, vícios…) sem consultar, o servidor devolve a resposta para ela uma vez, pedindo para fazer ou conferir.
- No modo voz, ela é instruída a responder em até 3 frases curtas, sem Markdown nem emoji.
- Se a IA falhar (rede, chave errada, tempo esgotado, crédito do OpenRouter no fim), o cérebro local responde, e a resposta traz `brain: "local"` e `ai_error` com o motivo. Pedido simples ele atende; no resto, ele diz que está sem a IA (e, se foi o crédito, que precisa recarregar), sem procurar a frase nos seus dados. Esses avisos não voltam para a IA no histórico. Se a IA já tinha mudado algo antes de cair, o cérebro local não repete o pedido (para não criar o lembrete duas vezes).
- Toda resposta diz quem respondeu (`brain: "ai"` ou `"local"`) e quais ferramentas foram usadas.
- Toda chamada leva `reasoning_effort` (`FORJA_LLM_REASONING`, `low` por padrão): pensar mais deixa a resposta mais lenta. No OpenRouter, o pedido vai só para provedores que não guardam os dados (`data_collection: deny`). Os PDFs são lidos como texto pelo próprio OpenRouter, de graça. Para ler PDF escaneado, `FORJA_LLM_PDF=mistral-ocr` usa o OCR pago deles.
- **Privacidade:** com a IA ligada, o que as ferramentas devolvem (checklist, metas, trechos de notas, finanças) vai para quem roda o modelo: em produção, o PC do dono, pela Tailscale; com o OpenRouter, ele e o provedor do modelo. As notas `privada` seguem fora das buscas.
- **Velocidade medida** (13/12/2026, Qwen4 35B-A3B pelo OpenRouter): de 0,9 a 1,8 s para respostas com uma ferramenta ou para ler uma foto ou um PDF curto, e ~3 s para um resumo do dia mais longo, em texto. Com as três ferramentas: de 0,6 a 2,6 s por mensagem no modo voz (guiar, consultar, criar ou marcar), e ~2,5 s a mais na mensagem em que a conversa é resumida.
- **Com o Muse Glimmer 1.5** (22/12/2026, raciocínio mínimo): de 1,5 a 2,3 s por mensagem com uma ferramenta (consultar, criar ou marcar) e ~1,9 s para ler uma foto.

As ferramentas do cérebro local funcionam por curl, para agentes de fora: `GET /api/assistant/tools` e `POST /api/assistant/tools/:nome`. Um agente de fora com token também pode usar a API inteira.

## No celular (instalar como app)

1. No Mac, rode `npm run start:rede`. Ele mostra um endereço tipo `http://192.168.0.12:3000`.
2. No celular, no mesmo Wi-Fi, abra esse endereço e entre na sua conta.
3. Menu **Mais → Instalar como app** mostra o passo a passo: no iPhone, Safari → Compartilhar → Adicionar à Tela de Início; no Android, Chrome → ⋮ → Instalar app.

O que muda com **https**: o iPhone instala mesmo em http, mas o Android só oferece "Instalar app", e os dois só liberam o **microfone do modo voz**, em https (ou localhost). Para ter https sem configurar certificado, use um túnel seguro até o seu Mac, por exemplo `tailscale serve 3000` (Tailscale, só seus aparelhos) ou `cloudflared tunnel --url http://localhost:3000` (Cloudflare; gera um link público, então mantenha uma senha forte). Abrir na rede expõe o app aos aparelhos do Wi-Fi: todas as rotas pedem login, mas não use `start:rede` em Wi-Fi público.

**Como o app fica no celular** (testado em 360×640, 375×667 e 390×844, todas as telas: sem rolagem para o lado e nada escondido atrás da barra de baixo):

- A barra de baixo fica presa na borda da tela. **Mais** abre uma folha de baixo com as telas que não estão na barra, na ordem da escada, e, embaixo, Tour, Dicas, Sobre e Sair.
- As janelas (novo hábito, nova meta etc.) sobem de baixo, na largura toda.
- O destaque de cada tela fica compacto, com o anel pequeno ao lado do título. Em Hábitos, os de hoje vêm primeiro e o resumo do dia (combo, últimos 7 dias e sequência) fica logo abaixo.
- Os campos de texto usam letra de 16px, e com isso o Safari não amplia a tela quando você toca neles.
- **Início:** a conversa da barra Fale com o Sigo cabe na tela visível; ao abrir, a tela rola até o campo ficar acima da barra de baixo.
- **Metas:** o destaque fica como nas outras telas (anel ao lado da identidade) e o resto desce na largura toda. Nas ações do plano, o texto usa a largura toda e os botões (status, rotina, remover) ficam numa linha embaixo.
- **Rotina:** a semana rola para o lado, com cada dia numa coluna legível e a coluna das horas presa; abre já no dia de hoje.
- **Prelúdio:** em celular baixo (iPhone SE, Android pequeno) o mapa e os passos diminuem para tudo caber, com o Entrar à vista.
- Botões pequenos no desenho (chaves de ligar, checkbox, ajuda) têm área de toque maior em volta.
- Nas Notas, as pastas e as tags viram faixas que rolam para o lado.

## Idioma

O app funciona em **português (Brasil)** e em **inglês (EUA)**. Na primeira vez, segue a língua do aparelho; para trocar, use **Idioma**, no começo do Perfil, ou os botões embaixo da tela de login (a página recarrega na língua escolhida). A escolha fica na conta: entrou em outro navegador, ou numa janela anônima, o app passa para a sua língua. Mudam os textos do app, as datas, os nomes de meses e dias e a moeda (real em português, dólar em inglês). Em inglês, também: os dados de exemplo, os e-mails, as mensagens do servidor, as respostas do assistente (com ou sem IA), o roteiro do dia, as quests sugeridas, os lembretes falados ("remind me to call mom tomorrow at 6pm") e a voz (vozes americanas, e o microfone ouve inglês). Conversas, notas, diário e o que você escreveu ficam como estão.

## Extensões

O Sigo é o app principal, e outros dois podem entrar nele como extensões: o **Sigo Companion** (chat e voz) e o **Teacher** (professor de inglês por voz). Cada um é um app à parte, com endereço e ícone próprios, e também funciona sozinho. **A conta é uma só, a do Sigo.**

- **Adicionar ou tirar:** menu **…** → **Extensões**. Os dois já vêm adicionados, no topo do menu **…**. Tirar do menu não apaga nada, e dá para adicionar de novo quando quiser.
- **Entrar:** aberto pelo menu, o app já entra com a sua conta. Aberto sozinho, o botão **Entrar com o Sigo** leva à tela de entrar do Sigo (senha ou biometria) e volta. No iPhone, cada app instalado guarda o próprio login, então pede para entrar uma vez em cada um.
- **O que cada um vê:** o Companion usa o chat, a voz, os anexos da conversa e o resumo dos seus próximos dias, para funcionar sem internet; o Teacher recebe só o seu nome e e-mail. Entrando pelo Sigo, nenhum deles vê a sua senha.

## Sigo Companion

Um app à parte, só para conversar com o Sigo: tem endereço próprio (abra pelo menu **…** do Sigo, **Sigo Companion**) e instala com nome e ícone próprios (no iPhone, Safari → Compartilhar → Adicionar à Tela de Início; no Android, Chrome → Instalar app). Usa o mesmo login, a mesma conta e os mesmos dados.

Quem usava o endereço antigo, `companion.html`, é levado ao novo. Vale instalar de novo a partir dele: o ícone antigo continua abrindo, mas por dentro do navegador.

É de propósito mínimo: **chat e voz**, mais nada. Sem fundo, sem cartões, sem abas; claro ou escuro conforme o aparelho, em português ou inglês.

- **Chat:** escreva e o Sigo responde com os seus dados (o dia, o checklist, metas, lembretes…). A conversa continua quando você volta; o lápis no topo começa outra, e a seta sai da conta.
- **Arquivos:** o **+**, ao lado do campo de texto, manda fotos, PDFs e outros arquivos (até 4 MB; as fotos são reduzidas antes); no computador, dá para colar ou soltar na página. Com a IA desligada, o Sigo guarda o arquivo, mas não o lê.
- **Voz:** com a caixa vazia, o botão é o **mic**. Tocou, a conversa vira voz e segue sozinha: você fala, ele responde falando e volta a ouvir, até você tocar em parar (ou 3 minutos sem ninguém falar). Falou por cima, ele para e escuta; se ainda estava pensando, larga aquela resposta e responde ao que você disse agora. Diga **pare de falar** (ou **stop talking**), ou toque no círculo, e ele cala e continua ouvindo. Ouve com o mesmo motor do modo voz do app (no aparelho) e fala com a voz do Sigo: em inglês, uma voz masculina americana (Puck); em português, uma masculina brasileira (Alex). Na primeira vez os modelos baixam (uns 60 MB em português, ou 75 MB em inglês; uma vez só): a legenda mostra quanto falta, e um som avisa quando já dá para falar. A tela fica acesa durante o modo voz. O atalho **Modo voz** do ícone já abre falando. O botão de pessoa ao lado do parar liga **Só a minha voz**: na primeira vez ele pede para ler 4 frases, e a calibragem do Companion instalado no iPhone é separada da do app.
- **Sem internet:** a cada abertura com internet, o Companion guarda no aparelho os seus próximos 7 dias: hábitos, rotina, lembretes e próximas ações das metas. Caiu a conexão, ele continua no básico, **em inglês** e sem baixar nada: os botões **What's left?**, **Next**, **Reminders** e **Goals**, ou uma frase simples no campo ("I just walked the dog", "remind me to buy milk tomorrow at 9"). Nada muda sem o seu toque: ele acha o hábito, você toca para marcar (tocar de novo desfaz). O que você marcou fica na fila e vai para o Sigo quando a internet volta. Lembrete salvo assim só ganha hora, e só avisa, depois disso. Hábito de um dia que já fechou entra no histórico, mas a sequência daquele dia não é refeita. Se só a IA cair, os mesmos botões aparecem, e o que você marca vai na hora. Sair da conta apaga tudo do aparelho; se houver algo por enviar, ele avisa antes.
- **Claro ou escuro:** segue o aparelho. O sol ou a lua no topo troca, e a escolha fica guardada; se você voltar para o mesmo tema do aparelho, ele volta a seguir o aparelho.
- Link para uma tela numa resposta abre o Sigo completo nessa tela.

## Gamificação

XP, nível, medalhas, prestígio, combo e escudos são opcionais e vêm **desligados**. Para ligar: **Perfil → Módulos → Gamificação** (na API, `PATCH /api/profile` com `gamification`). Onde este guia fala de XP na tela, é com ela ligada. Desligada:

- **Nada do jogo aparece:** nem números, nem avisos e sons de ganho. No Início e no Perfil, o anel mostra o checklist do dia. O Histórico e os últimos 7 dias contam as coisas feitas, em vez de XP. A sequência de dias continua.
- **Quests viram Missões**, com a mesma tela, o mesmo endereço e as mesmas rotas. O assistente também fala em missões e não cita XP.
- **Os ganhos continuam contando por trás:** quem ligar depois já começa no nível que acumulou.
- **Nada é descontado:** o fechamento do dia não tira XP. Recaída e quest abandonada ficam no histórico valendo 0. Os escudos são ganhos, mas não gastos: dois dias incompletos seguidos zeram a sequência.

O servidor decide os descontos (`addXp` em `game/xp.ts`); no frontend, as telas perguntam a `life().gamified`, e `life().named()` troca a palavra quest por missão.

## Regras de XP

As regras ficam no servidor (`backend/src/game/`, também em `GET /api/rules`). O app e um agente via API seguem exatamente as mesmas.

| Ganha | XP | Perde | XP |
|---|---|---|---|
| Hábito marcado | +5 | Recaída | −20 (revisar em até 24h devolve +10) |
| Combo do dia (checklist completo) | +10 | Dia com checklist incompleto | −15 |
| Diário escrito no dia | +10 | Sequência zerada (dois dias incompletos seguidos, sem escudo) | −20 |
| Reflexão dos egos | +10 | Dia sem diário | −5 |
| Primeira vez no Fluir no dia | +20 | Quest abandonada | −10 |
| Treino registrado | +15 | | |
| Quest: fácil / normal / difícil / lendária | +10 / 20 / 40 / 100 | **Teto de perda** | **40 por dia** |
| Ação de meta concluída | +10 | | |
| Meta alcançada | +50 | | |
| Revisão semanal | +20 | | |
| Dia de desafio / desafio concluído | +10 / +60 | | |

- **Níveis:** do nível L para o L+1 são `50 + (L−1) × 25` XP. Faixas: Bronze (1), Prata (10), Ouro (20), Platina (30).
- **Prestígio:** no nível 30 dá para voltar ao 1 com uma estrela (até 3).
- **Sequência:** soma 1 a cada dia com o checklist completo. **Um dia incompleto não a apaga:** ela para e continua no próximo dia completo. Só cai com dois incompletos seguidos. Dia sem nada para fazer não conta, nem a favor nem contra. Um deslize isolado quase não atrapalha um hábito; o que atrapalha é desistir depois dele.
- **Escudos:** 1 a cada 7 dias completos na sequência, no máximo 2. Um escudo é gasto só quando a sequência cairia.
- **Virada do dia:** na primeira requisição depois da meia-noite (no fuso do usuário), o servidor fecha os dias que passaram, aplica as penalidades, conta a sequência e gasta ou ganha escudos. Não precisa de cron.

## Início

O painel do dia, com a saudação pela hora no seu fuso (bom dia até 12h, boa tarde até 18h, boa noite depois). O cartão de cima é o destaque: o **anel do nível** (quanto falta para o próximo), o XP de hoje e a barra do checklist, com um tracinho por item. O chip **Próximo** marca o próximo item do checklist ali mesmo, e **Agora** mostra o bloco da rotina em andamento. À direita ficam sequência, o vício em foco, o placar dos Egos e o diário de hoje, cada um levando à sua tela.

Embaixo: o checklist do dia, a rotina como linha do tempo (o bloco atual aceso, com quanto falta), metas com a próxima ação de cada uma, quests, lembretes pendentes (com o Assistente ligado), os últimos 7 dias de XP e o Fluir. Logo abaixo da saudação fica a barra **Fale com o Sigo**, que vira a conversa com o Assistente (veja Módulos).

**Prelúdio:** logo depois de entrar na conta (login), antes do Início, **Como o Sigo se conecta** ocupa a tela, com a saudação, e se desenha: Identidade → Metas → (plano de ação) → Rotina → Hábitos → XP e nível; o Vision board dá uma imagem às metas; Notas e Diário ajustam as metas; Treinos e Desafios também somam XP; e a IA é o anel em volta de tudo. Embaixo do mapa ficam os 4 passos: quem eu sou, o que eu quero, como eu chego e o que eu repito. Só aparecem os módulos ligados. As caixas surgem, as linhas se desenham e uma luz corre por elas (com **reduzir movimento** ligado no aparelho, o desenho já aparece completo). Ele não sai sozinho: Enter, Esc ou **Entrar** abrem o Início; tocar numa caixa abre a tela dela. Abrir o app já logado vai direto ao Início; para ver de novo, **Mais → Como o Sigo se conecta**. O Sigo Companion não tem prelúdio.

### Histórico

A aba **Histórico** do Início (`#/calendar`) é o mês inteiro. O anel mostra os dias ativos do mês (com algum XP ou diário). Ao lado, o XP do mês (ou as coisas feitas, sem [gamificação](#gamificação)) e uma barra por dia; tocar numa barra ou num quadrado abre o que aconteceu naquele dia. À direita, o melhor dia, o placar das reflexões dos Egos no mês e a sequência. Não se registra nada aqui: ela só mostra o que você fez nas outras telas.

## Hábitos

O rastreador de hábitos, em três abas: **Do dia**, o checklist (`#/checklist`); [**Vícios**](#vícios), os hábitos que você quer largar; e [**Egos**](#egos), que conta os votos do que você marcou e das recaídas.

### Do dia

O anel mostra quantos itens do dia já foram feitos e quanto falta para o **combo**. Ao lado, os **últimos 14 dias** (7 no celular): completo, em parte, zerado ou sem itens. À direita ficam a sequência, o recorde e os escudos.

Marcar um item desenha o check, faz o "+5 XP" subir da linha e anda o anel. Itens de número ou minutos mostram a barra até a meta. Hábitos "X por semana" mostram uma bolinha por vez feita na semana.

### Vícios

A aba **Vícios** (`#/vices`) mostra o que você está vencendo, um vício por vez (os botões com o nome de cada vício trocam qual está em foco).

- **Contador:** o anel mostra os dias limpos e sobe ao vivo, até os segundos. O arco anda até o **próximo marco** (7, 30, 60, 100, 180 dias e 1 ano), e a trilha de marcos fica acesa conforme o seu recorde. O placar `bom × ruim` do topo é o dos Egos hoje.
- **Últimos 35 dias:** cada dia é sequência atual, limpo, recaída ou ainda por vir, com o total de dias limpos no período.
- **Registrar recaída:** escolha o que puxou e **segure o botão até a barra encher** (soltar antes cancela). O contador volta a zero, o recorde fica guardado e sai 20 XP. Por 10 segundos aparece **Desfazer**, que devolve contador, recorde e XP (`DELETE /api/vices/:id/relapses/:relapseId`, só a recaída mais recente).
- **O que te derruba:** os gatilhos das recaídas com a proporção de cada um, o histórico, e um relógio de 24 horas com o horário de cada recaída (com três ou mais, ele aponta a faixa de horário mais comum).
- **Seu plano pra essa hora:** o que fazer quando a vontade vier (`plan` em `PATCH /api/vices/:id`). Dá para escrever direto ou na revisão de uma recaída.
- **Vontades vencidas:** vezes no Fluir ligadas a este vício nos últimos 30 dias, contra as recaídas do mesmo período. **Estou com vontade agora** abre o Fluir já ligado ao vício (`vice_id` em `POST /api/channelings`).

### Egos

A aba **Egos** (`#/egos`) é o placar do dia entre o seu melhor e o seu pior lado, com uma corda que pende para quem está ganhando. O que você faz vota no melhor lado, e só recaída vota no pior: atrasar uma tarefa não conta contra você. Embaixo, os votos de hoje hora a hora, o balanço das reflexões dos últimos 21 dias, a reflexão do dia e a frase do dia.

## Vision board

As metas em imagens e frases (`#/vision-board`): a vida que você quer viver, um quadro por ano, cada item ligado a uma meta.

O quadro aparece **inteiro ou nada**: enquanto as fotos chegam (no máximo 4 por vez), fica um carregando só, com a contagem ("Carregando o quadro 3 de 8"), e quando todas chegaram o quadro entra de uma vez. Fotos já vistas não fazem o carregando voltar. Com rede ruim, depois de 40 s ele mostra o que tiver. Se uma foto não vier, o app tenta de novo sozinho (até 3 vezes); se ainda assim falhar, aparece **A imagem não carregou** com **Tentar de novo**.

## Identidade

O passo 1 da cadeia (`#/identity`), antes de Metas no menu:

- **Quem eu sou:** uma frase, com o que eu sustento e o que eu rejeito (valores e princípios). É o critério das metas.
- **O que eu sustento:** em grupos com nome (por exemplo, "Para mim mesmo", "Para com os outros", "Para minha companheira"). Em Editar, dá para renomear, criar e apagar grupos e itens. Um grupo sem nome é a lista simples de antes; grupo sem itens não aparece na tela.
- **Como eu tenho estado:** uma barra por semana, das últimas 8, com a resposta de "Como eu estou?" na revisão. Embaixo, as emoções mais marcadas no Diário em 30 dias; com pelo menos 10 dias escritos no mês anterior, aparece também quantas vezes eram.
- **O que eu quero:** as metas ativas, com o porquê de cada uma.

## Metas

O cartão de cima junta a cadeia: um anel por meta (as prioridades da semana, ou as ativas), na cor da área da vida, com a média no meio; a frase de quem eu sou, com o atalho para Identidade; e a semana, com as prioridades, o foco e a revisão.

**Revisão da semana:** pergunta **Como eu estou?** (mal, meio mal, ok, bem, muito bem), com as emoções do Diário daquela semana ao lado; **Isso ainda é o que eu quero?**, em que você toca nas metas que perderam o sentido; e o que avançou, travou e o que ajustar. Dá para responder só o que quiser. A meta marcada ganha um aviso no cartão dela, com **Ainda quero**, **Mudar a meta** e **Deixar de lado**. O aviso vale até a semana seguinte.

Cada meta mostra o progresso grande e uma linha com a marca **hoje**: onde ela deveria estar pelo tempo entre a criação e o prazo. Se o progresso está até 5 pontos abaixo disso ou acima, aparece **no ritmo**; abaixo, **atrás do ritmo**.

## Rotina

O anel mostra quantas horas estão planejadas hoje e quanto delas já passou. Ao lado, o bloco de agora (ou o próximo) com quanto falta, e uma faixa do dia das 5h à meia-noite com a hora atual. À direita, as horas da semana por categoria. Na grade, o bloco em andamento fica contornado, e os que já passaram ficam apagados.

## Perfil

O anel do nível fica em volta da foto (tocar nela troca a foto). Ao lado, a trilha dos níveis (Bronze, Prata, Ouro, Platina) e o XP da semana.

- **Entrar com biometria (E-mail e senha):** cadastra a digital ou o rosto deste aparelho para entrar sem digitar nada. Toque em **Entrar com biometria**, digite a senha e confirme no aparelho; na próxima vez, use o botão **Entrar com biometria** na tela de login (vale também no Sigo Companion). A digital e o rosto não saem do aparelho. A senha continua valendo, e quem já está logado não precisa confirmar nada ao abrir o app. A mesma janela lista os aparelhos e remove cada um. **Esqueci a senha** remove todos: depois, cadastre de novo. O botão só aparece em aparelho com digital, rosto ou senha de tela, e em https.
- **Backup (Seus dados):** **Exportar tudo (.zip)** baixa `forja-backup-AAAA-MM-DD.zip` com `backup.json` (todos os dados, inclusive fotos), as notas em `.md` na pasta `notas/`, uma subpasta por pasta do app (as do cofre em `notas/Cofre/`), cada uma com cabeçalho YAML (título, pasta, tags, datas), e um `LEIA-ME.txt`. Com notas no cofre, pede a senha do login antes, porque o backup leva o texto delas. As `.md` abrem em qualquer editor (Obsidian, VS Code) e servem de cópia legível; quem restaura é o `backup.json`.
- **Restaurar:** **Importar backup** aceita o `.zip` (mesmo descompactado e comprimido de novo, com uma pasta por fora) ou só o `backup.json`. Mostra a data e quantas notas o backup tem e pede confirmação, porque **substitui tudo**. Numa conta nova, a tela de boas-vindas tem o link **Restaurar um backup (.zip)**, que pula o primeiro acesso.

## Desafios

Duas abas: **30 dias** (`#/challenges`) e **Quests** (`#/quests`).

### 30 dias

Um desafio por vez, com começo e fim. O anel mostra os dias cumpridos até a medalha. Ao lado, os dias do desafio (cumprido, ficou de fora, hoje) e, à direita, quantas regras de hoje já foram marcadas. As medalhas dos desafios concluídos ficam embaixo. Sem desafio ativo, a tela mostra os desafios para escolher, com a duração e as regras de cada um.

### Quests (Missões, sem gamificação)

Desafios fora da zona de conforto, com passos, dificuldade (o XP vem dela) e prazo. Quest que repete cria a próxima rodada ao concluir; abandonar tira 10 XP.

O cartão de cima tem um anel por quest ativa, na cor da dificuldade (fácil verde, normal azul, difícil laranja, lendária roxa), que enche conforme os passos, e o XP em jogo. À direita, as concluídas, o ritmo do mês e a próxima a vencer.

- **Gerar quest:** o botão na aba Quests sugere uma quest. Escolha um tema (Social, Coragem, Corpo, Mente, Aventura, Gentileza, Responsa, Evento) ou deixe em Surpresa. Nada é salvo até você tocar em **Aceitar**; **Outra** pede uma nova, sem repetir as que já apareceram.
- **De onde vem:** com a IA ligada, ela escreve a quest a partir da sua identidade (tela Identidade), das metas ativas, da cidade do Perfil e das suas últimas quests. Escreva na identidade quem você quer ser ("um homem presente e corajoso", por exemplo) e as sugestões seguem essa direção. Sem IA, ou se ela falhar, vem uma das 51 quests prontas (`backend/src/modules/quests/ready-quests.ts`), e a janela avisa.
- **Dificuldade em degraus:** sem histórico, começa fácil. Três concluídas seguidas sobem um degrau; se a última foi abandonada, desce um. Lendária só se você pedir pela API.
- **Ideias por trás:** conversar com desconhecidos costuma ser melhor do que a gente imagina, e amizade nasce de tempo repetido com as mesmas pessoas (umas 50 horas até a amizade casual). Por isso, quests de fazer amigos pedem para voltar ao mesmo grupo várias vezes.
- **Eventos:** a IA não busca na web. Ela sugere o tipo de evento e onde procurar (Sympla, Meetup, Instagram), sem inventar data, endereço ou link: achar o evento é o primeiro passo. Ponha sua cidade em Perfil → Sua cidade.
- **Para agentes:** `POST /api/quests/generate` devolve o rascunho (`category`, `difficulty`, `exclude`, `avoid_categories` opcionais); para aceitar, `POST /api/quests` com ele.

## Fluir

O botão de ondas (no topo da barra lateral e no meio da barra de baixo, no celular) é para quando a vontade bate. Ele abre, de qualquer tela, direto na respiração: respirar, dar nota à vontade antes e depois e levar essa energia para outro lugar, em 4 passos. São cinco caminhos em destaque (Corpo, Dinheiro, Mente, Eu e Gente de verdade), ideias rápidas embaixo e um campo para escrever a sua; a lista fica em `CHANNELING_ACTIONS` (`game/catalog.ts`).

O botão **Histórico**, no topo da janela, mostra os seus números (total, hoje e a queda média da vontade) e as últimas 20 vezes, com a vontade antes → depois; a respiração espera enquanto você olha. O Fluir não tem tela própria: o endereço antigo (`#/channelings`) abre Vícios. Na API ele se chama `channelings`.

## Treinos

O anel fecha quando todas as fichas forem feitas na semana (segunda a domingo), com o número de treinos no meio. Ao lado, o último treino e os últimos 7 dias. À direita, o volume da semana comparado com o da anterior, o tempo treinando e o total de treinos. Cada ficha mostra os exercícios e avisa quando já foi feita na semana.

## Finanças

Entradas e saídas do mês, contas recorrentes (entram sozinhas todo mês, semana ou ano) e caixinhas para juntar dinheiro.

O cartão de cima mostra o mês: uma rosca com os gastos por categoria (cada categoria tem a sua cor, também no ícone dos lançamentos), o saldo, as barras de receitas contra despesas e quanto do que entrou já saiu. Cada caixinha tem um anel com quanto já foi guardado.

- **Extrato do banco pelo print** (fora da tela enquanto a IA está desligada): em Finanças, **Lançar extrato** recebe o print (ou o PDF) do app do banco, até 10 arquivos. A IA lê todas as linhas e lança o extrato inteiro de uma vez, e a resposta aparece na própria tela; "Continuar no Assistente" abre a conversa para pedir ajustes. Dá no mesmo mandar o print direto no Assistente e pedir para lançar. Precisa do módulo Assistente e da IA ligados. Pode mandar prints que se sobrepõem: o que já está lançado não entra de novo.
- **O que conta como "já lançado":** mesmo dia, tipo e valor. Um lançamento que veio de uma conta recorrente vale com até 3 dias de diferença, porque o banco paga no dia útil e a recorrência lança no dia marcado. Duas compras iguais no mesmo dia continuam sendo duas.
- **O que fica de fora:** pagamento de fatura do cartão (os gastos entram pelo extrato do cartão; senão contariam duas vezes), aplicação e resgate de investimento ou caixinha do banco, linha de saldo e data no futuro. A IA diz o que deixou de fora; se quiser lançar mesmo assim, peça e ela lança avulso. Transferência entre as suas próprias contas ela também não lança.
- **Conferir:** no fim, a IA diz quantos entraram, quantos já estavam e os totais de entradas e saídas do extrato, calculados pelo servidor. Compare com o total do banco.
- **Privacidade:** o print vai para o OpenRouter e para o provedor do modelo, como qualquer anexo.
- **Para agentes:** `POST /api/finance/import` com `items` (dia, tipo, valor, descrição e categoria de cada linha). Avulso: `POST /api/finance/entries`.

## Diário

Uma entrada por dia: o que você viveu, três gratidões, o marco do dia e as emoções. Só a entrada escrita no próprio dia dá XP; dá para voltar até 3 dias, sem pontuar.

O anel mostra os dias escritos no mês. Ao lado, o começo do que você escreveu hoje (ou o convite para escrever) e os últimos 7 dias. À direita, quantos dias seguidos você escreve, os marcos e o total de entradas. Os dias com marco têm uma estrela no calendário.

- **Escanear página** (fora da tela enquanto a IA está desligada): para quem escreve no papel. No editor do dia, **Escanear página** recebe a foto (ou o PDF) e a IA transcreve o texto no fim do que já está escrito, para você revisar antes de salvar. O botão **Escanear** do topo da tela abre o dia de hoje já com a câmera ou a galeria. Vale a mesma regra dos 3 dias, e precisa do Assistente e da IA ligados.
- **Para agentes:** `POST /api/assistant/attachments` com a foto e `POST /api/assistant/transcribe` com `{"attachment_ids":[…],"kind":"diary"}` devolvem o texto sem gravar nada; depois, `PUT /api/diary/{dia}`. Com `"kind":"note"` vem em Markdown, com `title`.

## Notas

Notas são textos livres em Markdown, independentes do diário: o diário é um registro por dia, e as notas são documentos que você reabre e edita.

- **Organização:** pasta, tags e fixar no topo.
- **Tela cheia:** o botão ao lado de "salvo" abre a nota ocupando a tela toda, em Ler (texto maior, numa coluna) e em Editar (só título e texto). Dá para trocar entre Ler e Editar sem sair, e o salvamento automático continua. No computador também entra na tela cheia do navegador. Esc ou o mesmo botão saem.
- **Copiar e baixar:** ao lado da tela cheia, um botão copia o Markdown inteiro da nota e outro baixa um arquivo `.md` com o título no nome. Valem em Ler, em Editar e na tela cheia, e levam o texto como está na tela.
- **Ligações entre notas:** escreva `[[Título]]` no texto. A outra nota mostra a primeira em "Mencionada em".
- **Ligações com o sistema:** "Ligar a…" conecta a nota a metas, ações, hábitos, blocos da rotina, quests, vícios, vision board ou outras notas. A meta passa a mostrar as notas ligadas a ela.
- **Mapa:** a aba Mapa desenha um grafo com as notas e tudo que está ligado a elas. Linha cheia é ligação; tracejada é citação `[[…]]` no texto. Arraste o mapa para girar em 3D: o que está na frente fica maior e mais forte, o que está no fundo fica menor e apagado, e o rótulo de quem está bem no fundo some até você passar o mouse. Passar o mouse num ponto acende as conexões dele. Duplo clique no fundo ou **Voltar ao 2D** achata de novo. Tocar numa legenda (Meta, Hábito, Rotina, Nota…) apaga aquele tipo: os pontos ficam quase transparentes, sem rótulo e sem clique, junto com as linhas deles; "citada no texto" apaga as linhas tracejadas. Toque de novo para mostrar. A escolha fica salva no aparelho.
- **Cofre:** o cadeado no topo da nota guarda ela no cofre. Nota no cofre some da lista, da busca, do mapa (2D e 3D), das ligações com metas e de tudo o que a IA lê. Para ver, toque em **Cofre**, na lista de pastas, e digite a senha do login. O cofre vale só para o aparelho que abriu e tranca quando você sai dele (outra pasta, o mapa ou outra tela), quando toca em **Trancar** ou depois de 10 minutos sem uso. Nota nova criada com o cofre aberto já nasce nele. Para tirar, abra a nota no cofre e toque no cadeado de novo. Se houver nota no cofre, **Exportar** (em Perfil) pede a senha do login, porque o backup leva o conteúdo delas; importar o backup devolve cada nota para o cofre.
- **Importação:** "Importar arquivos .md" aceita vários arquivos. O pacote `backend/import/vida-pessoal` entra com um clique: pastas viram pastas, o cabeçalho `apple-note-id` é lido, e os links do Apple Notes entre as notas viram `[[Título]]`. Importar de novo atualiza as notas em vez de duplicar.
- **Escanear (notas de papel)** (fora da tela enquanto a IA está desligada): o botão **Escanear** recebe a foto (ou o PDF) de uma ou mais páginas. A IA transcreve o texto como está escrito, sem resumir, e a nota nasce com o título da página, na pasta que estiver aberta, já em Editar para você conferir. Palavra que ela não consegue ler vira `[ilegível]`. Precisa do Assistente e da IA ligados; a foto vai para o OpenRouter, como qualquer anexo, e é apagada depois da leitura. O app não tem OCR próprio. Também dá para mandar a foto no assistente e pedir "cria uma nota com isso".
- **Para agentes:** `GET /api/notes?q=…`, `POST /api/notes`, `PUT /api/notes/{id}/links`, `GET /api/notes/graph`, `POST /api/notes/import`.

## Vídeos, Shorts e música

As três ideias vêm do projeto [foco](https://github.com/mattwdias/foco): ver só o que você escolheu, sem recomendação e sem rolagem infinita.

- **Vídeos:** só os mais recentes dos canais da sua curadoria, por categoria. Cada canal ganha a própria linha, com os vídeos lado a lado (role para o lado para ver mais); busca e favoritos ficam em grade. Vídeo aberto some do feed; a estrela guarda nos favoritos. Em **★ Favoritos**, cole o link de qualquer vídeo do YouTube para guardá-lo ali, mesmo que o canal não esteja na curadoria. Em **Canais**, arraste um canal de uma categoria para outra (no celular, pela alça à esquerda do nome): vídeos, vistos e favoritos vão junto. A busca ignora acento e caixa e usa um radical simples ("jejum" acha "jejuar").
- **Shorts:** um baralho **finito**, com os canais intercalados e os não vistos primeiro. O relógio só anda **enquanto o Short toca** (padrão 5 min). Quando zera, a aba bloqueia por um tempo (padrão 1 h). O saldo e o bloqueio ficam no servidor: valem em qualquer aparelho e não somem limpando o navegador. Ajuste em Perfil → Shorts e música.
- **Música de fundo:** vem desligada; ligue em Perfil → Shorts e música. É um botão no canto da tela, só de tocar e pausar: um piano calmo, em ciclo. Pausa sozinha quando um vídeo ou Short abre e volta depois. Baixa no primeiro toque (4 MB) e fica no aparelho: não baixa de novo, e continua tocando se a internet cair com o app aberto. O arquivo está em `frontend/public/musica`: Piano Nocturne No. 1 (My Yellow Garden Roses), de [Peter Bille Larsen](https://www.youtube.com/@peterbillelarsen), em [CC0](https://archive.org/details/Peter-Bille-Larsen-nocturne-no-1-my-yellow-garden-roses). As faixas do YouTube em `/api/music/tracks` continuam guardadas, mas o player não toca mais essa lista.
- **Vídeos novos:** chegam sozinhos ao abrir a tela, dos canais que estão há mais de 6 horas sem busca; **Atualizar** busca em todos na hora. Vêm do RSS público do YouTube, vídeos e Shorts, sem chave de API (até 15 por canal a cada vez, acumulando no banco). Os Shorts vêm da playlist de Shorts do canal ou, se ela não existir, por eliminação: feed do canal menos vídeos longos e lives. O YouTube pode bloquear IPs de datacenter: da AWS ele responde, mas, se parar, rode o servidor no seu computador.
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
