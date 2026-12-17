// Ouvido da Forja (Web Worker): detector de fala (Silero VAD, 2 MB) + transcrição (Whisper), no aparelho.
// O microfone chega aqui direto da AudioWorklet, em quadros de 512 amostras a 16 kHz (32 ms).
// O detector separa cada fala (com um pedacinho antes, para não cortar o começo) e o Whisper transcreve.
// Mensagens para a página: progress, ready, error, start (começou a falar), end, misfire, text, level.
// endereço do app (com o prefixo /prod quando o site vem direto do API Gateway)
const ROOT = location.origin + location.pathname.replace(/\/[^/]*$/, '');
const TF = ROOT + '/ai/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const REPOS = { tiny: 'onnx-community/whisper-tiny', base: 'onnx-community/whisper-base', small: 'onnx-community/whisper-small' };

let T = null, vad = null, asr = null, asrKey = '', device = 'wasm';
let vadState = null, vadSR = null, ctx64 = new Float32Array(64), vadLen = 576;
let listening = false, strict = false;

const post = (m, t) => self.postMessage(m, t || []);
const pending = new Set(); // arquivos que começaram a baixar e não terminaram: vão junto na mensagem de erro
const pendingText = () => [...pending].sort((a, b) => /\.onnx$/.test(b) - /\.onnx$/.test(a)).slice(0, 2).join(', ');
const progress = who => p => { if (p.file) { if (p.status === 'done') pending.delete(p.file); else if (p.status === 'initiate' || p.status === 'download' || p.status === 'progress') pending.add(p.file); } if (p.status === 'progress' || p.status === 'done') post({ type: 'progress', who, file: p.file, loaded: p.loaded ?? p.total ?? 0, total: p.total ?? 0 }); };
// download que cai no meio ("Load failed" no Safari, "Failed to fetch" no Chrome) tenta de novo;
// o que já tinha baixado fica no cache do Transformers.js e não baixa outra vez
const netErr = e => /load failed|failed to fetch|networkerror|network connection|network error|aborted/i.test(String(e && (e.message || e)));
async function retry(fn, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) { if (i >= tries || !netErr(e)) throw e; post({ type: 'warn', message: `download caiu (${pendingText() || 'runtime'}), tentando de novo (${i + 1}/${tries})` }); pending.clear(); await new Promise(r => setTimeout(r, 1500 * i)); }
  }
}

async function lib() {
  if (T) return T;
  T = await import(TF);
  const { env } = T;
  env.allowLocalModels = false;
  env.remoteHost = ROOT + '/ai/hf/';
  // Antes de baixar cada modelo, o Transformers.js sonda o tamanho com "Range: bytes=0-0". No Safari esse cabeçalho
  // exige pré-checagem CORS, e pré-checagem com redirecionamento (/ai → Hugging Face → CDN) é bloqueada: "Load failed".
  // Sem o Range a sondagem vira um GET simples (a biblioteca lê o content-length e cancela o corpo).
  const fetch0 = env.fetch;
  env.fetch = (url, opts) => { const h = opts && opts.headers; if (h instanceof Headers && h.get('Range') === 'bytes=0-0') h.delete('Range'); return fetch0(url, opts); };
  // o runtime WebAssembly também vem do servidor da Forja (o padrão seria a CDN)
  const w = env.backends?.onnx?.wasm;
  if (w && w.wasmPaths && typeof w.wasmPaths === 'object') for (const k of Object.keys(w.wasmPaths)) w.wasmPaths[k] = String(w.wasmPaths[k]).replace('https://cdn.jsdelivr.net/npm/', ROOT + '/ai/npm/');
  return T;
}
async function webgpu() { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; } }

async function loadVAD() {
  if (vad) return;
  vad = await T.AutoModel.from_pretrained('onnx-community/silero-vad', { config: { model_type: 'custom' }, dtype: 'fp32', device: 'wasm', progress_callback: progress('vad') });
  vadSR = new T.Tensor('int64', BigInt64Array.from([16000n]), []);
  resetVAD();
}
function resetVAD() { vadState = new T.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]); ctx64.fill(0); }
// Silero v5 espera 64 amostras do quadro anterior + 512 novas; se o modelo não aceitar, usa só as 512
async function speechProb(frame) {
  let x = frame;
  if (vadLen === 576) { x = new Float32Array(576); x.set(ctx64); x.set(frame, 64); }
  try {
    const { output, stateN } = await vad({ input: new T.Tensor('float32', x, [1, x.length]), sr: vadSR, state: vadState });
    vadState = stateN; ctx64 = frame.slice(-64);
    return output.data[0];
  } catch (e) { if (vadLen === 576) { vadLen = 512; resetVAD(); return speechProb(frame); } throw e; }
}

async function loadASR(size, want) {
  const repo = REPOS[size] || REPOS.base;
  const gpu = want !== 'wasm' && await webgpu();
  const key = repo + (gpu ? ':gpu' : ':cpu');
  if (asr && asrKey === key) return;
  if (asr) { try { await asr.dispose(); } catch { } asr = null; }
  const opts = dev => ({
    device: dev, progress_callback: progress('stt'),
    dtype: dev === 'webgpu' ? { encoder_model: size === 'small' ? 'fp16' : 'fp32', decoder_model_merged: 'q4' } : { encoder_model: 'q8', decoder_model_merged: 'q8' },
  });
  try { asr = await T.pipeline('automatic-speech-recognition', repo, opts(gpu ? 'webgpu' : 'wasm')); device = gpu ? 'webgpu' : 'wasm'; }
  catch (e) { if (!gpu) throw e; post({ type: 'warn', message: 'WebGPU falhou no reconhecimento, usando o processador: ' + (e.message || e) }); asr = await T.pipeline('automatic-speech-recognition', repo, opts('wasm')); device = 'wasm'; }
  asrKey = repo + (device === 'webgpu' ? ':gpu' : ':cpu');
  await asr(new Float32Array(16000), { language: 'portuguese', task: 'transcribe' }); // aquece (compila os shaders na 1ª vez)
}

/* ---------- separar as falas ---------- */
const PRE = 10;          // 320 ms antes do início
const END_SIL = 20;      // 640 ms de silêncio encerram a fala
const MIN_SPEECH = 8;    // menos de 256 ms de fala = barulho
const MAX_FRAMES = 860;  // ~27 s (o Whisper lê até 30 s)
const seg = { on: false, pre: [], buf: [], run: 0, speech: 0, sil: 0 };
let lvlN = 0, lvlAcc = 0;
function rms(f) { let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i]; return Math.sqrt(s / f.length); }

async function onFrame(frame) {
  if (!listening || !vad) return;
  const p = await speechProb(frame);
  lvlAcc = Math.max(lvlAcc, rms(frame)); if (++lvlN >= 3) { post({ type: 'level', v: Math.min(1, lvlAcc * 6), p }); lvlN = 0; lvlAcc = 0; }
  // enquanto a voz da Forja toca (strict), só conta como fala uma voz clara e contínua: evita interromper com eco
  const ON = strict ? 0.85 : 0.5, OFF = 0.35, START = strict ? 8 : 3;
  if (!seg.on) {
    seg.pre.push(frame); if (seg.pre.length > PRE) seg.pre.shift();
    seg.run = p >= ON ? seg.run + 1 : 0;
    if (seg.run >= START) { seg.on = true; seg.buf = seg.pre; seg.pre = []; seg.speech = seg.run; seg.sil = 0; post({ type: 'start' }); }
    return;
  }
  seg.buf.push(frame);
  if (p >= OFF) { seg.sil = 0; if (p >= ON) seg.speech++; } else seg.sil++;
  if (seg.sil >= END_SIL || seg.buf.length >= MAX_FRAMES) await finish();
}
async function finish() {
  const frames = seg.buf.slice(0, seg.buf.length - Math.max(0, seg.sil - 6)); // tira o silêncio do fim, deixa ~190 ms
  const ok = seg.speech >= MIN_SPEECH;
  seg.on = false; seg.buf = []; seg.run = 0; seg.speech = 0; seg.sil = 0;
  post({ type: 'end' });
  if (!ok || !asr) { post({ type: 'misfire' }); return; }
  const audio = new Float32Array(frames.length * 512); frames.forEach((f, i) => audio.set(f, i * 512));
  const t0 = performance.now();
  let text = '';
  try { text = String((await asr(audio, { language: 'portuguese', task: 'transcribe' })).text || '').trim(); }
  catch (e) { post({ type: 'error', where: 'stt', message: String(e.message || e) }); return; }
  if (junk(text)) text = '';
  post({ type: 'text', text, ms: Math.round(performance.now() - t0), dur: +(audio.length / 16000).toFixed(2) });
}
// frases que o Whisper inventa em silêncio ou barulho (vício de legendas de vídeo)
const JUNK = /amara\.org|legendas? (pela|por|feitas)|inscreva-se|se inscreva|obrigad[oa] por assistir|ative o sininho|^\W*$|^[\s[(♪*].*[\])♪*]\s*$/i;
const junk = t => !t || JUNK.test(t) || !/[a-zà-ú0-9]/i.test(t);

/* ---------- fila: um quadro de cada vez, na ordem ---------- */
const queue = []; let pumping = false;
async function pump() {
  if (pumping) return; pumping = true;
  try { while (queue.length) await onFrame(queue.shift()); }
  catch (e) { post({ type: 'error', where: 'vad', message: String(e.message || e) }); }
  finally { pumping = false; }
}

self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      await retry(lib); await retry(loadVAD);
      await retry(() => loadASR(m.stt || 'base', m.device || 'auto'));
      post({ type: 'ready', device, model: asrKey.split(':')[0] });
    } catch (err) { const msg = String(err.message || err); post({ type: 'error', where: 'load', message: netErr(err) && pending.size ? `${msg} (baixando ${pendingText()})` : msg }); }
  } else if (m.type === 'mic') {
    m.port.onmessage = ev => { if (!listening) return; queue.push(ev.data); if (queue.length > 400) queue.splice(0, queue.length - 400); pump(); };
  } else if (m.type === 'listen') {
    listening = !!m.on; queue.length = 0; seg.on = false; seg.pre = []; seg.buf = []; seg.run = 0; if (vad) resetVAD();
  } else if (m.type === 'strict') {
    strict = !!m.on;
  }
};
