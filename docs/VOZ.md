# Voz no aparelho: como funciona por dentro

Como o modo voz ouve e fala sem chamar IA de fora, o que já foi medido e o que falta. Para o uso no dia a dia, veja "Voz no aparelho" no [GUIA](GUIA.md#voz-no-aparelho).

## Quem faz o quê

| Tarefa | Onde roda |
|---|---|
| Ouvir (fala → texto) | no aparelho: Silero VAD + Whisper |
| Falar (texto → som) | no aparelho: Kokoro 82M. Os fonemas são feitos no servidor do Sigo |
| Entender o pedido, usar ferramentas, ler PDFs, documentos e imagens | a IA (`backend/src/ai/brain.ts`). Por enquanto, Muse Glimmer 1.5 pelo OpenRouter, só para testar; depois, o servidor de IA próprio. Sem IA, ou se ela falhar, responde o cérebro local (`brain-local.js`). Veja "Ligar a IA" no [GUIA](GUIA.md#ligar-a-ia) |

**Não há OCR no app.** Fotos de documentos, de notas de papel e PDFs vão direto para a IA, que lê sozinha. Um OCR no aparelho seria mais um download de centenas de MB (o GLM-OCR, por exemplo, tem 0,9 bilhão de parâmetros e uns 635 MB em q4) para fazer pior o que a IA já faz. O app fica só com o que precisa ser imediato: ouvir e falar.

## O caminho de uma fala

1. **Microfone.** `getUserMedia` com cancelamento de eco, redução de ruído e ganho automático. Uma AudioWorklet (`forja-mic`, em `voz-microfone.ts`) reduz o som para 16 kHz e manda quadros de 512 amostras (32 ms) por um `MessageChannel` direto ao worker do ouvido, sem passar pela página.
2. **Detectar fala.** O Silero VAD dá a chance de cada quadro ser voz. A fala começa com 3 quadros seguidos acima de 0,5 e termina com 20 quadros (640 ms) abaixo de 0,35. Entram também os 320 ms antes do início. Menos de 256 ms de voz é tratado como barulho, e uma fala é cortada em ~27 s (o Whisper lê até 30 s).
3. **Transcrever.** O Whisper transcreve na língua do app (português ou inglês). Frases que ele inventa no silêncio ("legendas pela comunidade amara.org", "inscreva-se", "obrigado por assistir") são descartadas.
4. **Decidir.** A página (`voice-mode.service.ts`) olha o estado: dormindo, só segue se a fala começar com "Sigo"; acordada, manda o texto ao assistente (`POST /api/assistant/messages` com `voice: true`).
5. **Responder.** O servidor devolve a resposta e, em `reply.speech`, as frases já prontas para falar, cada uma com o texto e os fonemas.
6. **Falar.** O worker da fala gera cada frase com o Kokoro (24 kHz), e a página toca uma depois da outra. A primeira toca enquanto as outras são geradas.
7. **Sem eco.** No Chrome, o cancelamento de eco do microfone só reconhece o som que sai por WebRTC. Por isso a voz do Sigo passa por uma conexão WebRTC local (as duas pontas no mesmo aparelho) antes de tocar. Assim dá para interromper falando, mesmo sem fone. Safari e Firefox já cancelam o eco de tudo que a página toca.

## Quando algo falha, a voz não fica muda

| Falha | O que acontece |
|---|---|
| Kokoro na placa de vídeo dá erro ou gera áudio mudo ou com NaN (conferido no aquecimento e em cada frase) | troca sozinho para o processador (q8) e avisa no console: "voz: A voz na placa de vídeo…" |
| A conexão WebRTC local não abre em 4 s (rede, VPN, firewall) ou cai no meio | toca direto no alto-falante. O painel mostra "saída direta" em vez de "saída sem eco". No Chrome, aí falar por cima pode ser atrapalhado pelo eco |
| Nenhuma frase sai do Kokoro, ou ele não responde em 25 s | fala com a voz do navegador na língua do app (pt-BR ou en-US) |
| iPhone | a voz do navegador é liberada já no toque que abre o modo voz, para a reserva também ter som |

Testado no Chromium sem tela, simulando cada falha: nos quatro casos a frase saiu com som. O caso da placa de vídeo não dá para simular sem placa e ainda falta conferir num Chrome de verdade.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `frontend/src/app/screens/dashboard/voice-mode/` | o modo voz na tela: estados, interrupção e ajustes |
| `frontend/src/voice/` | o que o app e o companion dividem: `ear.ts` (ouvido), `mouth.ts` (fala), `voice-audio.ts` (saída sem eco), `wake-word.ts` (palavra de ativação), `browser-speech.ts` (a reserva com a voz do navegador), `device.ts` (celular fraco ou forte), `settings.ts` (ajustes guardados no aparelho), `crash-guard.ts` (a página morreu com a voz ligada?) e `protocol.ts` (as mensagens dos workers) |
| `frontend/src/workers/voz-ouvido.ts` | worker do ouvido: VAD + Whisper |
| `frontend/src/workers/voz-fala.ts` | worker da fala: Kokoro e as vozes |
| `frontend/src/workers/voz-microfone.ts` | AudioWorklet do microfone |
| `frontend/src/workers/transformers.ts` e `model-fetch.ts` | carregam o Transformers.js e cuidam da rede dos modelos |
| `backend/src/voice/phonemes.ts` | texto → texto falável → frases → fonemas (eSpeak NG pt-br) |
| `backend/src/voice/model-files.ts` | baixa, guarda e serve os modelos e o runtime em `/ai/...` |
| `backend/src/modules/voice/voice.routes.ts` | `GET /api/voice` (modelos, cache, fonemas) e `POST /api/voice/phonemize` |
| `frontend/public/sw.js` | o service worker não guarda nada de `/ai/` e só apaga os próprios caches (`forja-shell-*`) |

Mensagens entre a página e os workers:

| Worker | Recebe | Manda |
|---|---|---|
| ouvido | `init {stt, device}`, `mic {port}`, `listen {on}`, `strict {on}` | `progress`, `ready {device, model}`, `warn`, `error {where}`, `start`, `end`, `misfire`, `text {text, ms, dur}`, `level {v, p}` |
| fala | `init {device, voice}`, `voice`, `say {id, i, ps, voice, speed}`, `cancel {id}` | `progress`, `ready {device}`, `warn`, `error`, `audio {id, i, audio, sr, ms}`, `sayError` |

## Modelos

Todos rodam pelo Transformers.js 4.3.2, que traz o ONNX Runtime Web. As revisões ficam fixadas em `backend/src/voice/model-files.ts` (as que foram testadas). Para trocar um modelo, mude a revisão ali e teste de novo.

| Modelo | Repositório | Placa de vídeo (WebGPU) | Processador (WebAssembly) |
|---|---|---|---|
| Silero VAD v5 | `onnx-community/silero-vad` | processador sempre, 2 MB | 2 MB |
| Whisper tiny (padrão no celular fraco), base (padrão) ou small | `onnx-community/whisper-*` | encoder fp32 (small: fp16) + decoder q4 | encoder e decoder q8 (tiny: encoder fp32) |
| Kokoro 82M v1.0 | `onnx-community/Kokoro-82M-v1.0-ONNX` | fp32, 326 MB | q8, 92 MB |

- Vozes pt-BR: `pf_dora` (padrão), `pm_alex` e `pm_santa`. Em inglês (app em inglês): `am_michael` (padrão, masculina), `af_heart` e `af_bella`; os fonemas saem do eSpeak em `en-us`, com o mesmo ajuste do misaki para o inglês americano (`ENGLISH_FIXES` em `voice/phonemes.ts`). Trocou o idioma, a voz guardada passa para a padrão da língua nova. Cada voz é uma tabela de 510 × 256 números, e o estilo usado depende de quantos fonemas a frase tem.
- No celular, ouvir e falar rodam no processador, a não ser que a pessoa escolha a placa de vídeo nos ajustes. Veja "Celular fraco".
- **O encoder do tiny não vai compactado.** Em q8 ele erra 160% das palavras em português (inventa texto); inteiro, 25%, por 23 MB a mais. O base em q8 erra 13%. Medido em 30 gravações reais do FLEURS pt-BR. O encoder em q4 é lento demais no processador.
- **Downloads de `/ai` sem credenciais e sem cabeçalhos extras** (`frontend/src/workers/model-fetch.ts`, instalado pelo `transformers.ts` antes de carregar a biblioteca). Na AWS sem CDN, `/ai` redireciona para o Hugging Face e daí para a CDN dele, que responde `Access-Control-Allow-Origin: *`. O pedido começa no mesmo site e leva credenciais; o Safari mantém isso depois do redirecionamento e bloqueia ("Credentials flag is true" no Web Inspector; no app, "Reconhecimento no aparelho falhou: Load failed (baixando onnx/model.onnx)"). O Chrome tira as credenciais e não mostra o problema, e com CDN não há redirecionamento, então o bug some e volta conforme a infraestrutura. Cabeçalhos fora da lista simples do CORS (como o `Range: bytes=0-0` que o Transformers.js manda para saber o tamanho) também são tirados, porque pediriam pré-checagem em cada salto. Os testes em `frontend/test/model-fetch.test.mts` simulam o Safari e rodam no deploy.
- No Safari do Mac, os dois usam a placa de vídeo como nos outros navegadores. Pelo processador o Kokoro levava ~7,7 s por frase, contra ~1,2 s na placa (medido no WebKit, frase de 4 s de áudio). A troca para o processador no Safari (#26) partiu de uma hipótese errada: a falha era o CORS, não o tamanho do download.
- Quando a fala cai para a voz do navegador, o console diz o porquê ("voz: usando a voz do navegador: …"): Kokoro carregando ou com erro, fonemas que não vieram, áudio não liberado ou Kokoro que não respondeu em 25 s.
- Download que cai no meio é tentado de novo até 3 vezes (o que já baixou fica no cache do Transformers.js). Se falhar de vez, a mensagem diz qual arquivo estava baixando.
- O primeiro download fica em cerca de 70 MB no celular fraco, 170 MB no processador e 530 MB com a placa de vídeo. Depois cada aparelho guarda os modelos no cache do navegador (`transformers-cache`; as vozes em `forja-voz`).

## Celular fraco

O iPhone encerra a página que passa de ~1,5 GB de memória, e um pouco antes nos modelos com menos memória ([WebKit 277848](https://bugs.webkit.org/show_bug.cgi?id=277848)). Não há erro para tratar: a página some e recarrega. Até dezembro de 2026, o modo voz do app abria no iPhone os modelos da placa de vídeo, e um iPhone SE 3 (4 GB) travava. Pico de memória da página no WebKit do Mac, app incluído nas duas linhas em negrito:

| Combinação | Pico |
|---|---|
| base na placa de vídeo + Kokoro (o app, antes) | 2,8 GB + 0,9 GB no processo da placa de vídeo |
| base + Kokoro no processador, abrindo juntos (o companion, antes) | 2,0 GB |
| **base + Kokoro, runtime menor, um de cada vez (celular forte)** | **1,1 GB** |
| **tiny + voz do celular (celular fraco)** | **0,84 GB** |

O que segura a memória, em ordem de efeito:

1. **Runtime sem a placa de vídeo.** O Safari compila o runtime inteiro em cada worker. Para o processador basta o `ort-wasm-simd-threaded.wasm` (14 MB) no lugar do `asyncify` (27 MB): metade do pico, e abre mais rápido. Quem troca é o `loadTransformers`.
2. **Sem Kokoro no celular fraco.** Fala com a voz do próprio celular, que também começa na hora (o Kokoro no processador leva ~1,5 vez a duração da frase). Dora, Alex e Santa continuam nos ajustes.
3. **Um modelo de cada vez** em todo celular: o Kokoro só abre depois do ouvido.
4. **Fechou a voz, fecham os workers** no celular fraco. Reabrir leva 1 a 2 s no Mac.

**Quem é fraco** (`voice/device.ts`): Android com menos de 8 GB ou que não diz a memória; iPhone com tela de menos de 393 pontos de largura ou de 414 (o Safari não diz a memória, e são essas as larguras em que existem modelos de 4 GB ou menos); iPad. Na dúvida, é fraco. Nele, os ajustes não mostram o Whisper small nem a placa de vídeo.

**Se mesmo assim a página morrer** (`voice/crash-guard.ts`): uma marca fica no aparelho enquanto a voz está ligada. Se ela ainda está lá na próxima abertura, a voz desce um degrau: primeiro os modelos leves, depois o reconhecimento do navegador. A troca aparece nos ajustes, e a pessoa pode voltar.

Para medir de novo: abra o app no WebKit do Playwright e leia `footprint -p <pid do WebContent>` (`phys_footprint_peak`). **Falta conferir num iPhone de verdade**: os números são do Mac.

## Fonemas no servidor

O Kokoro precisa receber fonemas no mesmo formato em que foi treinado: a saída do eSpeak NG convertida pelo mapa do misaki. O `kokoro-js` e o pacote `phonemizer` só trazem inglês. O eSpeak NG completo tem licença GPL-3, e rodando só no servidor ele não vai para o navegador.

- Pacote: `@echogarden/espeak-ng-emscripten`. Leva ~1 ms por frase e dá a mesma saída do eSpeak NG oficial (conferido em 41 de 41 trechos).
- `speakable()`: tira o Markdown e os emojis e escreve o que a voz deve dizer. Links viram "o link", "09:22" vira "9 horas e 22", "15/12" vira "15 de dezembro", "R$ 1.234,56" vira "1234 reais e 56 centavos", "%" vira "por cento", e abreviações como "vc", "pq" e "hj" são escritas por extenso.
- `sentences()`: frases de até 220 caracteres. Uma frase longa é cortada numa vírgula, e frases muito curtas são juntadas.
- `phonemize()`: roda o eSpeak, refaz as ligações entre os sons de cada fonema, aplica o mapa do misaki e mantém a pontuação (que o Kokoro usa para as pausas).
- **Não "corrija" a saída:** o eSpeak pt-br dá `æ` no "a" final sem acento e `y`/`w` no "e"/"o" finais. O Kokoro foi treinado assim.

## Downloads pelo servidor (`/ai`)

- Rotas: `/ai/hf/<repo>/resolve/<revisão>/<arquivo>` e `/ai/npm/<pacote>`. Só passam os repositórios e pacotes da lista, com a revisão fixada.
- Na primeira vez, o servidor baixa do Hugging Face ou do jsDelivr gravando no disco e entregando ao aparelho ao mesmo tempo (o progresso na tela é real). Depois serve do disco com cache imutável.
- Pedidos parciais (`Range: bytes=0-0`, que o Transformers.js usa para saber o tamanho) passam direto, sem guardar. Um arquivo que deu 404 fica lembrado.
- Pede sem compressão (`accept-encoding: identity`): o `fetch` do Node descompacta sozinho, e o tamanho compactado que vem no cabeçalho não bateria com o arquivo.
- A pasta é `backend/data/ai` (fora do git). `FORJA_AI_DIR` muda o lugar.

## Estados do modo voz

`loading` → `sleeping` (esperando "Sigo") → `hearing` → `thinking` → `speaking` → `listening` (12 s) → `sleeping`.

- **Palavra de ativação:** "Sigo" numa das três primeiras palavras, depois de "ei", "ok", "oi" e parecidos. Vale também o que o Whisper costuma escrever no lugar (`frontend/src/voice/wake-word.ts`: cigo, sego, sigu, sigou, seego…, e "see go"/"si go" em duas palavras). Lista fechada em vez de comparação aproximada: "sigo" está a uma letra de "digo", "siga" e "sino", que começam frases comuns. Quem reconhece é o próprio Whisper, no aparelho.
- **Interromper:** enquanto o Sigo fala, o detector fica mais exigente (chance ≥ 0,85 por 8 quadros, 256 ms), para o eco que sobrar não contar como fala. Quando você fala por cima, a voz some em fade e o estado vira `hearing`.
- **A fala mais nova vale:** se você fala de novo enquanto ela pensa, a resposta antiga fica só no chat, sem voz por cima.
- **Comandos:** "encerrar", "tchau" ou "sair" fecham o modo voz; "pode dormir", "obrigado", "valeu" ou "só isso" voltam a esperar o nome.
- **Muletas no começo** ("espera,", "então,", "olha,", "por favor,"…) são ignoradas pelo cérebro local, então "espera, me lembra de…" cria o lembrete.
- **Reserva:** se o aparelho não consegue rodar os modelos, usa o reconhecimento e a voz do navegador (que mandam o áudio ao Google ou à Apple).

## Velocidade medida (13/12/2026)

Chromium sem tela num Mac, tudo no processador (WebAssembly em um núcleo):

| Etapa | Tempo |
|---|---|
| Abrir o modo voz com os modelos já no servidor | ~3,5 s até começar a ouvir |
| Fonemas no servidor | ~1 ms por frase |
| Whisper base, frase de 2 a 3 s | ~2,2 s |
| Whisper base, frase de 3,6 s | ~3,5 s |
| Kokoro q8, 3,6 s de áudio | ~5,5 s (1,5 vez mais lento que o tempo real) |
| Do fim da fala até a resposta chegar | ~3 s com o cérebro local (inclui os 640 ms de silêncio que marcam o fim) |
| Resposta da IA no modo voz (Qwen4 35B-A3B pelo OpenRouter, uma ferramenta) | 1,5 a 1,8 s, que somam aos ~3 s acima |

Depois que a resposta chega, a voz ainda espera o Kokoro gerar a primeira frase, o que no processador leva ~1,5 vez a duração dela. **Isso ainda não é "extremamente rápido".** Com a placa de vídeo, o Whisper e o Kokoro devem ficar bem abaixo disso, mas essa parte ainda não foi medida (veja abaixo).

O processador usa um núcleo só porque a página não tem isolamento de origem (os cabeçalhos COOP/COEP), que é o que o ONNX Runtime precisa para usar vários núcleos. Esses cabeçalhos hoje quebrariam os vídeos do YouTube embutidos.

## O que falta

1. **A placa de vídeo não foi usada nos testes.** No Chromium sem tela, a página tinha WebGPU, mas os dois workers caíram para o processador, e a causa ainda não foi encontrada. Agora os workers avisam o motivo no console ("voz: WebGPU falhou…"), e o painel do modo voz mostra onde cada parte roda ("ouvido: placa de vídeo" ou "processador"). Próximo passo: abrir num Chrome de verdade e ler esse aviso.
2. **Vários núcleos no processador.** Ligar `Cross-Origin-Embedder-Policy: credentialless` e abrir os vídeos do YouTube em iframes `credentialless` (sem cookies). O ganho esperado é de 2 a 4 vezes, mas não foi medido, e o suporte varia entre navegadores.
3. **Processar no servidor** como opção para celulares fracos: o aparelho manda o áudio, e o servidor do Sigo roda o Whisper e o Kokoro. Ainda não existe. Entenderia melhor que o Whisper tiny, mas o áudio sairia do aparelho.
4. O microfone só funciona em https ou localhost (veja "No celular" no GUIA).

## Como testar sem falar

- **Ciclo fala → ouvido:** o Kokoro gera uma frase, o áudio é reduzido para 16 kHz e entra no worker do ouvido pelo mesmo `MessageChannel` do microfone. O Whisper tem que devolver a frase. Resultado: "Forja, me lembra de pagar a fatura amanhã às 9 horas." voltou igual (o teste foi feito quando a palavra de ativação era "Forja", o nome antigo do app).
- **Microfone falso:** Chromium com `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=fala.wav%noloop`, e um WAV com três frases geradas pelo próprio Kokoro e pausas entre elas:

| Fala | Esperado | Resultado |
|---|---|---|
| "Bom dia a todos, hoje vai chover." | ignorar (sem "Forja") | ignorou |
| "Forja, como está meu dia?" (com o nome antigo) | acordar e responder | respondeu; transcrição em 2,2 s |
| "Espera, me lembra de beber água daqui a 10 minutos.", falada por cima da resposta | parar de falar, ouvir e criar o lembrete | parou e ouviu. O lembrete não saía por causa do "espera"; depois da correção das muletas foi criado (conferido pela API) |
| 12 s de silêncio | voltar a dormir | voltou |

- Dicas para esse teste: `VZ`, `VOICE` e `AS` são `const` do script, então não ficam em `window` (use `typeof VZ`). Recarregue a página depois de pôr o token no `localStorage`. Sem `%noloop`, o Chrome repete o WAV sem parar.
- API: `npm test` passa (224 chamadas, 0 falhas).

## Na AWS

Na nuvem não há servidor ligado para baixar e guardar os modelos. Eles ficam no S3, nos mesmos caminhos que o app pede (`/ai/hf/<repo>/resolve/main/<arquivo>` e `/ai/npm/<pacote>`), e o CloudFront entrega como se fosse o proxy: os aparelhos continuam sem falar com o Hugging Face nem com o jsDelivr. O `infra/bootstrap.sh` com `MODELS=1` envia o que está em `backend/data/ai` (as revisões fixadas em `voice/model-files.ts`). Modelo que nunca foi baixado no computador não existe na nuvem: use-o uma vez no `npm start` e rode o bootstrap de novo com `MODELS=1`. Os fonemas (eSpeak NG, GPL-3) rodam na Lambda `forja-backend-voice`, só no servidor, como antes.
