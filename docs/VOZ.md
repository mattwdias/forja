# Voz no aparelho: como funciona por dentro

Como o modo voz ouve e fala sem chamar IA de fora, o que já foi medido e o que falta. Para o uso no dia a dia, veja "Voz no aparelho" no [GUIA](GUIA.md#voz-no-aparelho).

## Quem faz o quê

| Tarefa | Onde roda |
|---|---|
| Ouvir (fala → texto) | no aparelho: Silero VAD + Bem-te-vi (em inglês, Moonshine); Whisper como opção |
| Saber quem fala ("Só a minha voz", opcional) | no aparelho: WeSpeaker ResNet34 |
| Falar (texto → som) | no aparelho: Paradee 8M. Os fonemas são feitos no servidor do Sigo |
| Entender o pedido, usar ferramentas, ler PDFs, documentos e imagens | a IA (`backend/src/ai/brain.ts`). Por enquanto, Muse Glimmer 1.5 pelo OpenRouter, só para testar; depois, o servidor de IA próprio. Sem IA, ou se ela falhar, responde o cérebro local (`brain-local.js`). Veja "Ligar a IA" no [GUIA](GUIA.md#ligar-a-ia) |

**Não há OCR no app.** Fotos de documentos, de notas de papel e PDFs vão direto para a IA, que lê sozinha. Um OCR no aparelho seria mais um download de centenas de MB (o GLM-OCR, por exemplo, tem 0,9 bilhão de parâmetros e uns 635 MB em q4) para fazer pior o que a IA já faz. O app fica só com o que precisa ser imediato: ouvir e falar.

## O caminho de uma fala

1. **Microfone.** `getUserMedia` com cancelamento de eco, redução de ruído e ganho automático. Uma AudioWorklet (`forja-mic`, em `voz-microfone.ts`) reduz o som para 16 kHz e manda quadros de 512 amostras (32 ms) por um `MessageChannel` direto ao worker do ouvido, sem passar pela página.
2. **Detectar fala.** O Silero VAD dá a chance de cada quadro ser voz. A fala começa com 3 quadros seguidos acima de 0,5 e termina com 20 quadros (640 ms) abaixo de 0,35. Entram também os 320 ms antes do início. Menos de 256 ms de voz é tratado como barulho, e uma fala é cortada em ~27 s (o Whisper lê até 30 s).
3. **Conferir de quem é a voz**, se "Só a minha voz" estiver ligado. Fala de outra pessoa para aqui, sem virar texto (veja [Só a minha voz](#só-a-minha-voz)).
4. **Transcrever.** O Bem-te-vi transcreve em português; com o app em inglês, quem transcreve é o Moonshine. O Bem-te-vi escreve os números por extenso, e `voice/spoken-numbers.ts` passa para algarismos ("às três e meia" → "às 3:30"): sem isso, o lembrete ia para as 9h. Frases que o Whisper inventa no silêncio ("legendas pela comunidade amara.org", "inscreva-se", "obrigado por assistir") são descartadas.
5. **Decidir.** A página (`voice-mode.service.ts`) olha o estado: dormindo, só segue se a fala começar com "Sigo"; acordada, manda o texto ao assistente (`POST /api/assistant/messages` com `voice: true`).
6. **Responder.** O servidor devolve a resposta e, em `reply.speech`, as frases já prontas para falar, cada uma com o texto e os fonemas.
7. **Falar.** O worker da fala gera cada frase com o Paradee (24 kHz), e a página toca uma depois da outra. A primeira toca enquanto as outras são geradas.
8. **Sem eco.** No Chrome, o cancelamento de eco do microfone só reconhece o som que sai por WebRTC. Por isso a voz do Sigo passa por uma conexão WebRTC local (as duas pontas no mesmo aparelho) antes de tocar. Assim dá para interromper falando, mesmo sem fone. Safari e Firefox já cancelam o eco de tudo que a página toca.

## Quando algo falha, a voz não fica muda

| Falha | O que acontece |
|---|---|
| A conexão WebRTC local não abre em 4 s (rede, VPN, firewall) ou cai no meio | toca direto no alto-falante. O painel mostra "saída direta" em vez de "saída sem eco". No Chrome, aí falar por cima pode ser atrapalhado pelo eco |
| Nenhuma frase sai do Paradee, ou ele não responde em 25 s | fala com a voz do navegador na língua do app (pt-BR ou en-US) |
| O arquivo da voz ou a lista de fonemas guardados no navegador estragaram | ao abrir, o worker diz "olá" para si mesmo e confere se todos os fonemas são conhecidos e se há som (`warmUp`). Se não, a página apaga os arquivos da fala e baixa de novo, uma vez por dia e só com o servidor respondendo (`voice-repair.ts`). Sem essa conferência, uma lista vazia fazia a tela dizer "Falando" e sair só um estalo |
| iPhone | a voz do navegador é liberada já no toque que abre o modo voz, para a reserva também ter som |

Testado no Chromium sem tela, simulando cada falha: nos quatro casos a frase saiu com som. O caso da placa de vídeo não dá para simular sem placa e ainda falta conferir num Chrome de verdade.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `frontend/src/app/screens/dashboard/voice-mode/` | o modo voz na tela: estados, interrupção e ajustes |
| `frontend/src/voice/` | a voz no app, que o Sigo Companion copia daqui num commit fixo: `ear.ts` (ouvido), `mouth.ts` (fala), `voice-audio.ts` (saída sem eco), `wake-word.ts` (palavra de ativação), `browser-speech.ts` (a reserva com a voz do navegador), `device.ts` (celular fraco ou forte), `settings.ts` (ajustes guardados no aparelho), `crash-guard.ts` (a página morreu com a voz ligada?), `voiceprint.ts` (a regra de "é a mesma voz?"), `enrollment.ts` (as frases da calibragem e o que é recusado), `voiceprint-store.ts` (a assinatura guardada no aparelho), `voice-files.ts` e `voice-repair.ts` (os arquivos guardados pelo navegador e o conserto deles) e `protocol.ts` (as mensagens dos workers) |
| `frontend/src/workers/voz-ouvido.ts` | worker do ouvido: abre os modelos e troca mensagens com a página |
| `frontend/src/workers/listener.ts` | separa as falas, confere de quem é a voz e pede o texto |
| `frontend/src/workers/speaker.ts` | o modelo que tira a assinatura da voz |
| `frontend/src/workers/voz-fala.ts` | worker da fala: Paradee e as vozes |
| `frontend/src/workers/bem-te-vi.ts` | o Bem-te-vi: os três modelos e a escrita do texto |
| `frontend/src/workers/speech-audio.ts` | o áudio preparado para ele: cortes nas pausas e espectro mel |
| `frontend/src/voice/spoken-numbers.ts` | números por extenso → algarismos |
| `frontend/src/voice/loading.ts` | quanto falta para a voz abrir (barra de progresso). Tem o tamanho mínimo de cada modelo: trocou um modelo, atualize ali |
| `frontend/src/workers/paradee-file.ts` | corrige o arquivo da voz depois do download, para ele abrir no navegador |
| `frontend/src/workers/voz-microfone.ts` | AudioWorklet do microfone |
| `frontend/src/workers/transformers.ts` e `model-fetch.ts` | carregam o Transformers.js e cuidam da rede dos modelos |
| `backend/src/voice/phonemes.ts` | texto → texto falável → frases → fonemas (eSpeak NG pt-br) |
| `shared/voice-models.ts` | a lista dos modelos e a revisão de cada um; o Sigo Companion usa a mesma |
| `backend/src/voice/model-files.ts` | baixa, guarda e serve os modelos e o runtime em `/ai/...` |
| `backend/src/modules/voice/voice.routes.ts` | `GET /api/voice` (modelos, cache, fonemas) e `POST /api/voice/phonemize` |
| `frontend/public/sw.js` | o service worker não guarda nada de `/ai/` e só apaga os próprios caches (`forja-shell-*`) |

Mensagens entre a página e os workers:

| Worker | Recebe | Manda |
|---|---|---|
| ouvido | `init {stt, device, lang, filter}`, `mic {port}`, `listen {on}`, `strict {on}`, `filter {filter}`, `enroll {on}` | `progress`, `ready {device, model}`, `warn`, `error {where}`, `start`, `end`, `maybe`, `other`, `enrolling`, `sample {voiceprint, seconds, noise}`, `misfire`, `text {text, ms, dur}`, `level {v, p}` |
| fala | `init {voice}`, `voice`, `say {id, i, ps, voice, speed}`, `cancel {id}` | `progress`, `ready`, `error`, `audio {id, i, audio, sr, ms}`, `sayError` |

## Modelos

Todos rodam pelo Transformers.js 4.3.2, que traz o ONNX Runtime Web. As revisões ficam fixadas em `backend/src/voice/model-files.ts` (as que foram testadas). Para trocar um modelo, mude a revisão ali e teste de novo.

| Modelo | Repositório | Placa de vídeo (WebGPU) | Processador (WebAssembly) |
|---|---|---|---|
| Silero VAD v5 | `onnx-community/silero-vad` | processador sempre, 2 MB | 2 MB |
| Bem-te-vi (só português do Brasil, padrão) | `marcelolx/bemtevi` | processador sempre, 48 MB | w4a8, 48 MB |
| Whisper base ("Com inglês") ou small ("Preciso") | `onnx-community/whisper-*` | encoder fp32 (small: fp16) + decoder q4 | encoder e decoder q8 |
| Moonshine base (só inglês) | `onnx-community/moonshine-base-ONNX` | processador sempre, 63 MB | q8, 63 MB |
| Paradee 8M Pt-BR (português) | `eraldohug/Paradee-8M-PtBr` | processador sempre, 8,5 MB por voz | int8, 8,5 MB por voz |
| Paradee 8M v1.3 (inglês) | `sahilmahendrakar/Paradee-8M-v1.3` | processador sempre, 8,5 MB com todas as vozes | int8, 8,5 MB |
| WeSpeaker ResNet34-LM (só com "Só a minha voz") | `onnx-community/wespeaker-voxceleb-resnet34-LM` | processador sempre, 7 MB | q8, 7 MB |

- Vozes pt-BR: `pm_alex` (padrão, masculina) e `pf_dora`, um arquivo cada. Em inglês (app em inglês): `am_puck` (padrão, masculina) e `af_heart`, no mesmo arquivo, cada uma com um número; os fonemas saem do eSpeak em `en-us`, com o mesmo ajuste do misaki para o inglês americano (`ENGLISH_FIXES` em `voice/phonemes.ts`). Trocou o idioma, a voz guardada passa para a padrão da língua nova.
- **Paradee no lugar do Kokoro (dezembro de 2026).** O Paradee é o Kokoro 82M destilado em 8M de parâmetros, com as mesmas vozes (licença Apache 2.0). No processador, em 4 frases (31 s de fala): Kokoro q8 levou 47 s, Paradee 1,5 s. Numa comparação de ouvido, soaram iguais. Saíram as vozes que ele não tem: Santa, Michael e Bella. O worker apaga do aparelho os arquivos do Kokoro (92 a 326 MB).
- **O arquivo do Paradee é corrigido no aparelho** (`paradee-file.ts`). Ele faz uma conta em precisão dupla, que o ONNX Runtime Web não tem, e não abre ("Could not find an implementation for Cast(13)"). O worker troca esses 4 trechos por precisão simples logo depois do download, e é o arquivo corrigido que vai para o cache. Trocou a revisão do modelo? Se os trechos mudarem, a voz avisa em vez de tocar errado.
- **Moonshine em inglês** (licença MIT). Em 40 gravações reais do LibriSpeech (280 s), no processador: Whisper base errou 11,1% das palavras em 90 s; Moonshine base, 6,8% em 21 s. O Moonshine tiny (28 MB, 8,3%, 9,5 s) **não serve**: em comandos curtos devolve vazio ("What's left today?" sumiu em 5 de 8 vezes). O Transformers.js limita o texto dele a 6 pedaços de palavra por segundo e corta frases curtas: por isso o worker manda o próprio limite. Em inglês, "Preciso" continua sendo o Whisper small.
- **NeuTTS Mini 1, testado e recusado:** em português soa como de Portugal, e não tem versão para navegador.
- No celular, ouvir roda no processador, a não ser que a pessoa escolha a placa de vídeo nos ajustes. Falar roda sempre no processador. Veja "Celular fraco".
- **Bem-te-vi no lugar do Whisper em português (dezembro de 2026, licença Apache 2.0).** No processador do Mac, com 30 gravações reais do FLEURS pt-BR (481 s) e 60 comandos em vozes sintéticas:

  | | Erro nas gravações | Tempo por comando | "Sigo" | "dashboard" |
  |---|---|---|---|---|
  | Bem-te-vi | 12,2% | 0,3 s | 14 de 15 | 0 de 5 |
  | Whisper tiny (saiu) | 24,1% | 1,0 s | 10 de 15 | 3 de 5 |
  | Whisper base | 13,8% | 2,2 s | 11 de 15 | 4 de 5 |
  | Whisper small | 6,6% | ~10 s (com o Mac ocupado) | 12 de 15 | 5 de 5 |

  Nenhum acordou nas 85 frases que não chamavam. O Bem-te-vi só conhece português e não põe pontuação: quem mistura palavras em inglês usa "Com inglês" ou "Preciso". Em silêncio e em ruído ele devolve vazio, em vez de inventar frases. O worker apaga do aparelho os arquivos do Whisper quando o Bem-te-vi abre.
- **O Bem-te-vi não passa pelo `pipeline` do Transformers.js:** é um RNN-T de três modelos, e a biblioteca só abre os arquivos. O preparo do áudio copia o do autor (`frontend.py` e `runtime.py` em github.com/marcelolx/bemtevi): partes de até 16 s, um chiado mínimo onde o redutor de ruído do navegador deixou zeros e o espectro normalizado. Mudou a revisão, confira os dois arquivos.
- **Downloads de `/ai` sem credenciais e sem cabeçalhos extras** (`frontend/src/workers/model-fetch.ts`, instalado pelo `transformers.ts` antes de carregar a biblioteca). Na AWS sem CDN, `/ai` redireciona para o Hugging Face e daí para a CDN dele, que responde `Access-Control-Allow-Origin: *`. O pedido começa no mesmo site e leva credenciais; o Safari mantém isso depois do redirecionamento e bloqueia ("Credentials flag is true" no Web Inspector; no app, "Reconhecimento no aparelho falhou: Load failed (baixando onnx/model.onnx)"). O Chrome tira as credenciais e não mostra o problema, e com CDN não há redirecionamento, então o bug some e volta conforme a infraestrutura. Cabeçalhos fora da lista simples do CORS (como o `Range: bytes=0-0` que o Transformers.js manda para saber o tamanho) também são tirados, porque pediriam pré-checagem em cada salto. Os testes em `frontend/test/model-fetch.test.mts` simulam o Safari e rodam no deploy.
- No Safari do Mac, o Whisper usa a placa de vídeo como nos outros navegadores. A troca para o processador no Safari (#26) partiu de uma hipótese errada: a falha era o CORS, não o tamanho do download.
- Quando a fala cai para a voz do navegador, o console diz o porquê ("voz: usando a voz do navegador: …"): Paradee carregando ou com erro, fonemas que não vieram, áudio não liberado ou Paradee que não respondeu em 25 s.
- Download que cai no meio é tentado de novo até 3 vezes (o que já baixou fica no cache do Transformers.js). Se falhar de vez, a mensagem diz qual arquivo estava baixando.
- O primeiro download fica em cerca de 60 MB em português e 75 MB em inglês, em qualquer aparelho. Com o Whisper, sobe para cerca de 90 MB ("Com inglês") ou 260 MB ("Preciso") no processador, e mais com a placa de vídeo. Depois cada aparelho guarda os modelos no cache do navegador (`transformers-cache`; as listas de fonemas e de pedaços de palavra em `forja-voz`).

## Celular fraco

O iPhone encerra a página que passa de ~1,5 GB de memória, e um pouco antes nos modelos com menos memória ([WebKit 277848](https://bugs.webkit.org/show_bug.cgi?id=277848)). Não há erro para tratar: a página some e recarrega. Até dezembro de 2026, o modo voz do app abria no iPhone os modelos da placa de vídeo, e um iPhone SE 3 (4 GB) travava. Pico de memória da página no WebKit do Mac, medido em dezembro de 2026:

| Combinação | Pico |
|---|---|
| base na placa de vídeo + Kokoro (o app, antes) | 2,8 GB + 0,9 GB no processo da placa de vídeo |
| base + Kokoro no processador, abrindo juntos (o companion, antes) | 2,0 GB |
| base + Kokoro, runtime menor, um de cada vez (celular forte, antes) | 1,1 GB |
| **base + Paradee (celular forte)** | **0,90 GB** |
| tiny + voz do celular (celular fraco, antes) | 0,82 GB |
| tiny + Paradee (celular fraco, por poucas horas) | 0,81 GB |
| **Bem-te-vi + Paradee (todos), com uma fala de 10 s** | **0,45 a 0,52 GB** |
| Whisper base + Paradee, com a mesma fala (opção "Com inglês") | 0,71 GB |

O que segura a memória, em ordem de efeito:

1. **Runtime sem a placa de vídeo.** O Safari compila o runtime inteiro em cada worker. Para o processador basta o `ort-wasm-simd-threaded.wasm` (14 MB) no lugar do `asyncify` (27 MB): metade do pico, e abre mais rápido. Quem troca é o `loadTransformers`.
2. **Voz leve.** Com o Kokoro, o celular fraco falava com a voz do próprio aparelho. O Paradee não aumenta o pico, então a voz do Sigo fala em todos. A voz do aparelho continua nos ajustes e é a reserva se a página morrer.
3. **Um modelo de cada vez** em todo celular: a voz só abre depois do ouvido.
4. **Fechou a voz, fecham os workers** no celular fraco. Reabrir leva 1 a 2 s no Mac.

**Quem é fraco** (`voice/device.ts`): Android com menos de 8 GB ou que não diz a memória; iPhone com tela de menos de 393 pontos de largura ou de 414 (o Safari não diz a memória, e são essas as larguras em que existem modelos de 4 GB ou menos); iPad. Na dúvida, é fraco. Nele, os ajustes não mostram o Whisper small nem a placa de vídeo.

**Se mesmo assim a página morrer** (`voice/crash-guard.ts`): uma marca fica no aparelho enquanto a voz está ligada. Se ela ainda está lá na próxima abertura, a voz desce um degrau: primeiro os modelos leves e a voz do celular, depois o reconhecimento do navegador. A troca aparece nos ajustes, e a pessoa pode voltar.

Para medir de novo: abra o app no WebKit do Playwright e leia `footprint -p <pid do WebContent>` (`phys_footprint_peak`). **Falta conferir num iPhone de verdade**: os números são do Mac.

## Fonemas no servidor

O Paradee aprendeu com o Kokoro e precisa receber os fonemas no mesmo formato em que ele foi treinado: a saída do eSpeak NG convertida pelo mapa do misaki. O `kokoro-js` e o pacote `phonemizer` só trazem inglês. O eSpeak NG completo tem licença GPL-3, e rodando só no servidor ele não vai para o navegador.

- Pacote: `@echogarden/espeak-ng-emscripten`. Leva ~1 ms por frase e dá a mesma saída do eSpeak NG oficial (conferido em 41 de 41 trechos).
- `speakable()`: tira o Markdown e os emojis e escreve o que a voz deve dizer. Links viram "o link", "09:22" vira "9 horas e 22", "15/12" vira "15 de dezembro", "R$ 1.234,56" vira "1234 reais e 56 centavos", "%" vira "por cento", e abreviações como "vc", "pq" e "hj" são escritas por extenso.
- `sentences()`: frases de até 220 caracteres. Uma frase longa é cortada numa vírgula, e frases muito curtas são juntadas.
- `phonemize()`: roda o eSpeak, refaz as ligações entre os sons de cada fonema, aplica o mapa do misaki e mantém a pontuação (que a voz usa para as pausas).
- **Não "corrija" a saída:** o eSpeak pt-br dá `æ` no "a" final sem acento e `y`/`w` no "e"/"o" finais. O Kokoro foi treinado assim, e o Paradee aprendeu com ele.

## Downloads pelo servidor (`/ai`)

- Rotas: `/ai/hf/<repo>/resolve/<revisão>/<arquivo>` e `/ai/npm/<pacote>`. Só passam os repositórios e pacotes da lista, com a revisão fixada.
- Na primeira vez, o servidor baixa do Hugging Face ou do jsDelivr gravando no disco e entregando ao aparelho ao mesmo tempo (o progresso na tela é real). Depois serve do disco com cache imutável.
- Pedidos parciais (`Range: bytes=0-0`, que o Transformers.js usa para saber o tamanho) passam direto, sem guardar. Um arquivo que deu 404 fica lembrado.
- Pede sem compressão (`accept-encoding: identity`): o `fetch` do Node descompacta sozinho, e o tamanho compactado que vem no cabeçalho não bateria com o arquivo.
- A pasta é `backend/data/ai` (fora do git). `FORJA_AI_DIR` muda o lugar.

## Estados do modo voz

`loading` → `sleeping` (esperando "Sigo") → `hearing` → `thinking` → `speaking` → `listening` (12 s) → `sleeping`.

- **Palavra de ativação:** "Sigo" numa das três primeiras palavras, depois de "ei", "ok", "oi" e parecidos. Vale também o que o Whisper costuma escrever no lugar (`frontend/src/voice/wake-word.ts`: cigo, sego, sigu, sigou, seego…, e "see go"/"si go" em duas palavras). Lista fechada em vez de comparação aproximada: "sigo" está a uma letra de "digo", "siga" e "sino", que começam frases comuns. Quem reconhece é o próprio modelo do ouvido, no aparelho. Em inglês, o Moonshine escreve "Seago" ou "Seagull" e às vezes gruda o "okay" ("Ksego"); com esses na lista, acordou em 31 de 32 frases (4 vozes, 2 velocidades) e em nenhuma das 40 que não chamavam. O Whisper base, antes, acordava em 9 das mesmas 32.
- **Interromper:** enquanto o Sigo fala, o detector fica mais exigente (chance ≥ 0,85 por 8 quadros, 256 ms), para o eco que sobrar não contar como fala. Quando você fala por cima, a voz some em fade e o estado vira `hearing`. Como essa certeza só vem depois de 256 ms, o ouvido guarda ~1 s e volta até onde a fala começou: sem isso, "pare de falar" chegava como "falar" ou vazio.
- **"Pare de falar" ou "stop talking"** (`voice/hush.ts`), nas duas línguas: ele cala, continua ouvindo e nada vai para a IA. Se estava pensando, a resposta só aparece escrita. Por cima da voz dele, valem também "para", "chega", "stop" e as formas tortas que o reconhecedor escreve. Com o app em português, o Bem-te-vi escreve "stop talking" como soa ("istoptokin", "stop tokin"): a lista aceita. Um toque no círculo faz o mesmo.
- **A fala mais nova vale:** se você fala de novo enquanto ela pensa, a resposta antiga fica só no chat, sem voz por cima.
- **No Companion, falar por cima cancela.** Pensando ou falando, ele cala, descarta a fila de áudio e larga o pedido (`AbortController`); a mensagem nova vai com `interrupt: true`, na mesma conversa, e o servidor para a resposta antiga (`backend/src/ai/interrupt.ts`), que não fica no chat. Por isso ali "pare de falar" enquanto ele pensa também cancela; o toque no círculo, não: a resposta aparece escrita. Pensando, o detector também fica no modo exigente: um barulho não cancela a resposta, e o ouvido guarda ~1 s, para não perder o começo da frase.
- **Comandos:** "encerrar", "tchau" ou "sair" fecham o modo voz; "pode dormir", "obrigado", "valeu" ou "só isso" voltam a esperar o nome.
- **Muletas no começo** ("espera,", "então,", "olha,", "por favor,"…) são ignoradas pelo cérebro local, então "espera, me lembra de…" cria o lembrete.
- **Reserva:** se o aparelho não consegue rodar os modelos, usa o reconhecimento e a voz do navegador (que mandam o áudio ao Google ou à Apple).

## Só a minha voz

Opcional, desligado de fábrica. Com ele, o modo voz e o Companion só atendem quem fez a calibragem: a fala de outra pessoa ou da TV não interrompe o Sigo, não vira texto e não sai do aparelho.

**Calibragem.** A pessoa lê 4 frases (`PHRASES`). De cada uma o modelo tira 256 números que descrevem o timbre, e a média das quatro é a assinatura. Uma frase é recusada se tiver menos de 1,6 s de fala, se o barulho na pausa depois dela passar de 40% da altura da voz, ou se não parecer com as anteriores (nota < 0,38). Duas recusas seguidas por não parecer recomeçam do zero, porque a errada pode ser a primeira. Com 4 frases o erro cai para 0,5%; com uma só seria 1,5%. A cada frase aceita toca um som, que sobe um degrau por vez (dó, mi, sol, dó: `climb` em `voice-audio.ts`). A assinatura é do timbre, não das palavras: vale nos dois idiomas, mas a mesma pessoa em inglês e em português ainda não foi medida.

**O que fica guardado.** Só a assinatura, em `localStorage` (`sigo.voz.assinatura`). O áudio não é guardado, e nada disso vai para o servidor. Cada aparelho tem a sua. No iPhone, um app na Tela de Início tem armazenamento próprio: o Sigo, o Companion e o Safari são calibrados separadamente.

**A regra** (`isSameVoice`). A nota vai de -1 a 1. Pessoas diferentes ficam perto de 0. O corte da fala inteira é 0,30 (flexível), 0,36 (normal) ou 0,44 (rigoroso), e ele muda com o momento:

| Momento | Nota exigida no normal |
|---|---|
| Começo da fala: 1 s de voz e depois a cada 768 ms, sobre o último 1,5 s | 0,42 numa conferida, ou 0,32 em duas seguidas |
| A pessoa já foi reconhecida nesta fala | 0,29. Duas conferidas seguidas abaixo disso encerram a frase dela, mesmo com a TV ainda falando |
| Fala que acabou sem ser reconhecida | 0,36. Com menos de 1,2 s, 0,29; com menos de 1 s, até 15 s depois de a pessoa falar, 0,21 |

O detector avisa `maybe` quando ouve alguém. Só vira `start` (que cala o Sigo) quando a voz é reconhecida; se for de outra pessoa, sai `other` e a tela mostra "Ouvi outra voz".

**Medido** com gravações reais do FLEURS pt-BR no Mac, rigor normal:

| Situação | A pessoa não foi reconhecida | Outra pessoa foi aceita | Tempo até reconhecer |
|---|---|---|---|
| Silêncio | 0,2% | 1,9% | 1,1 s |
| TV 10 dB mais baixa que a pessoa | 2,4% | 2,1% | 1,6 s |
| Sala com eco | 2,4% | 0,8% | 1,9 s |

- São 414 frases da própria pessoa e 6.979 de outras. Rigoroso aceita menos gente estranha e erra mais com o dono; flexível, o contrário (com um corte 0,01 mais baixo que o dele, 5 a 7% de estranhos aceitos).
- TV sem parar, 66 testes: a pessoa foi ouvida em 93% com a TV 10 dB mais baixa e em 82% com ela 6 dB mais baixa. A TV sozinha foi aceita 0,11 vez a cada 16 s.
- O worker de verdade no WebKit, 22 pessoas: frase do dono aceita em 22, frase curta dele em 17, frase de outra pessoa em 1, frase curta de outra em 1. TV, dono e TV de novo: ouviu o dono em 21.
- Memória no WebKit do Mac, com o app aberto: 558 MB sem o filtro, 621 MB com ele. O pico não mudou (847 MB).

**O que ele não faz:**

- Não separa vozes ao mesmo tempo: se a TV fala junto com a pessoa, as palavras dela podem entrar no texto.
- Não é senha. Uma gravação da voz ou alguém com voz parecida pode passar. Para trancar o app existe a biometria.
- Voz rouca ou microfone muito diferente pedem **Refazer**.
- Só funciona com o reconhecimento no aparelho. O do navegador ouve qualquer um; por isso ele é só a reserva, quando os modelos não abrem.
- No modo voz do app, interromper o Sigo falando por cima leva cerca de 1 s a mais, o tempo de saber quem é. No Companion ele se cala antes de saber: a fala fica em pausa (`Mouth.hold`) e é descartada se era a pessoa (`silence`), ou continua de onde parou se era a TV (`release`). Depois de ouvir outra voz, ele não pausa de novo na mesma resposta. Medido no Chromium, com voz sintética: 0,6 s até calar, contra 1,75 s antes. Se sobrar muito eco no microfone (−30 dB), a própria voz do Sigo pode causar uma dessas pausas, de ~1 s; ela não o interrompe.
- **Falta conferir num iPhone de verdade.**

**Modelo:** [WeSpeaker](https://github.com/wenet-e2e/wespeaker) ResNet34-LM, treinado no VoxCeleb, na versão ONNX de `onnx-community`. Licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), que pede este crédito. Trocou o modelo? Mude `MODEL` em `voiceprint-store.ts`: a assinatura de um não serve no outro.

## Velocidade medida (13/12/2026)

Chromium sem tela num Mac, tudo no processador (WebAssembly em um núcleo):

| Etapa | Tempo |
|---|---|
| Abrir o modo voz com os modelos já no servidor | ~3,5 s até começar a ouvir |
| Fonemas no servidor | ~1 ms por frase |
| Bem-te-vi, comando curto (25/12/2026) | ~0,3 s |
| Bem-te-vi, fala de 10 s (motor do Safari) | ~1,4 s |
| Whisper base, frase de 2 a 3 s | ~2,2 s |
| Whisper base, frase de 3,6 s | ~3,5 s |
| Paradee, 4,6 s de áudio (25/12/2026, motor do Safari) | ~0,2 s (20 vezes mais rápido que o tempo real) |
| Do fim da fala até a resposta chegar | ~3 s com o cérebro local (inclui os 640 ms de silêncio que marcam o fim) |
| Resposta da IA no modo voz (Qwen4 35B-A3B pelo OpenRouter, uma ferramenta) | 1,5 a 1,8 s, que somam aos ~3 s acima |

Depois que a resposta chega, a voz começa em até ~0,3 s. O Whisper, como opção, é o que pesa no processador. Com a placa de vídeo ele deve ficar bem abaixo disso, mas essa parte ainda não foi medida (veja abaixo).

O processador usa um núcleo só porque a página não tem isolamento de origem (os cabeçalhos COOP/COEP), que é o que o ONNX Runtime precisa para usar vários núcleos. Esses cabeçalhos hoje quebrariam os vídeos do YouTube embutidos.

## O que falta

1. **A placa de vídeo não foi usada nos testes.** No Chromium sem tela, a página tinha WebGPU, mas os dois workers caíram para o processador, e a causa ainda não foi encontrada. Agora os workers avisam o motivo no console ("voz: WebGPU falhou…"), e o painel do modo voz mostra onde cada parte roda ("ouvido: placa de vídeo" ou "processador"). Próximo passo: abrir num Chrome de verdade e ler esse aviso.
2. **Vários núcleos no processador.** Ligar `Cross-Origin-Embedder-Policy: credentialless` e abrir os vídeos do YouTube em iframes `credentialless` (sem cookies). O ganho esperado é de 2 a 4 vezes, mas não foi medido, e o suporte varia entre navegadores.
3. **Processar no servidor** como opção para celulares fracos: o aparelho manda o áudio, e o servidor do Sigo roda o Whisper. Ainda não existe. Entenderia melhor que o Bem-te-vi, mas o áudio sairia do aparelho.
4. O microfone só funciona em https ou localhost (veja "No celular" no GUIA).

## Como testar sem falar

- **Ciclo fala → ouvido:** a voz do Sigo gera uma frase, o áudio é reduzido para 16 kHz e entra no worker do ouvido pelo mesmo `MessageChannel` do microfone. O ouvido tem que devolver a frase. Resultado: "Forja, me lembra de pagar a fatura amanhã às 9 horas." voltou igual (o teste foi feito quando a palavra de ativação era "Forja", o nome antigo do app).
- **Microfone falso:** Chromium com `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=fala.wav%noloop`, e um WAV com três frases geradas pela própria voz do Sigo e pausas entre elas:

| Fala | Esperado | Resultado |
|---|---|---|
| "Bom dia a todos, hoje vai chover." | ignorar (sem "Forja") | ignorou |
| "Forja, como está meu dia?" (com o nome antigo) | acordar e responder | respondeu; transcrição em 2,2 s |
| "Espera, me lembra de beber água daqui a 10 minutos.", falada por cima da resposta | parar de falar, ouvir e criar o lembrete | parou e ouviu. O lembrete não saía por causa do "espera"; depois da correção das muletas foi criado (conferido pela API) |
| 12 s de silêncio | voltar a dormir | voltou |

- Dicas para esse teste: `VZ`, `VOICE` e `AS` são `const` do script, então não ficam em `window` (use `typeof VZ`). Recarregue a página depois de pôr o token no `localStorage`. Sem `%noloop`, o Chrome repete o WAV sem parar.
- API: `npm test` passa (224 chamadas, 0 falhas).

## Na AWS

**Sem CloudFront (como está hoje)**, a Lambda responde `/ai` com um redirecionamento para o Hugging Face ou o jsDelivr, na revisão fixada, e o aparelho baixa de lá. Modelo novo só precisa estar em `MODEL_REVISIONS`.

**Com CloudFront:** na nuvem não há servidor ligado para baixar e guardar os modelos. Eles ficam no S3, nos mesmos caminhos que o app pede (`/ai/hf/<repo>/resolve/main/<arquivo>` e `/ai/npm/<pacote>`), e o CloudFront entrega como se fosse o proxy: os aparelhos continuam sem falar com o Hugging Face nem com o jsDelivr. O `infra/bootstrap.sh` com `MODELS=1` envia o que está em `backend/data/ai` (as revisões fixadas em `shared/voice-models.ts`). Modelo que nunca foi baixado no computador não existe na nuvem: use-o uma vez no `npm start` e rode o bootstrap de novo com `MODELS=1`. Os fonemas (eSpeak NG, GPL-3) rodam na Lambda `forja-backend-voice`, só no servidor, como antes.
