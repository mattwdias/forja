// Fala da Forja (Web Worker): Kokoro 82M com vozes em pt-BR (Dora, Alex, Santa), no aparelho.
// Recebe frases já em fonemas (o servidor converte com o eSpeak NG) e devolve o áudio a 24 kHz,
// uma frase de cada vez: a página começa a tocar a primeira enquanto as próximas são geradas.
// endereço do app (com o prefixo /prod quando o site vem direto do API Gateway)
const ROOT = location.origin + location.pathname.replace(/\/[^/]*$/, '');
const TF = ROOT + '/ai/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const REPO = 'onnx-community/Kokoro-82M-v1.0-ONNX';

let T = null, model = null, tok = null, device = 'wasm', cancelBelow = 0;
const voices = new Map();
const post = (m, t) => self.postMessage(m, t || []);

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
  const w = env.backends?.onnx?.wasm;
  if (w && w.wasmPaths && typeof w.wasmPaths === 'object') for (const k of Object.keys(w.wasmPaths)) w.wasmPaths[k] = String(w.wasmPaths[k]).replace('https://cdn.jsdelivr.net/npm/', ROOT + '/ai/npm/');
  return T;
}
async function webgpu() { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; } }

// voz = vetor de estilo (510 × 256 floats), meio MB; guardado no cache do navegador
async function voice(name) {
  if (voices.has(name)) return voices.get(name);
  const url = `${ROOT}/ai/hf/${REPO}/resolve/main/voices/${name}.bin`;
  let buf = null, cache = null;
  try { cache = await caches.open('forja-voz'); const hit = await cache.match(url); if (hit) buf = await hit.arrayBuffer(); } catch { }
  if (!buf) {
    const r = await fetch(url); if (!r.ok) throw new Error(`voz ${name} indisponível (${r.status})`);
    buf = await r.arrayBuffer();
    try { if (cache) await cache.put(url, new Response(buf.slice(0))); } catch { }
  }
  const v = new Float32Array(buf); voices.set(name, v); return v;
}

const progress_callback = p => { if (p.status === 'progress' || p.status === 'done') post({ type: 'progress', who: 'tts', file: p.file, loaded: p.loaded ?? p.total ?? 0, total: p.total ?? 0 }); };
// na placa de vídeo o fp32 é o que soa certo; no processador o q8 (92 MB) é leve e rápido
async function loadModel(dev) { model = await T.StyleTextToSpeech2Model.from_pretrained(REPO, { device: dev, dtype: dev === 'webgpu' ? 'fp32' : 'q8', progress_callback }); device = dev; }
// a placa de vídeo falhou ou gerou áudio mudo: troca para o processador e avisa a página
async function toCpu(why) {
  post({ type: 'warn', message: `A voz na placa de vídeo ${why}. Usando o processador.` });
  try { await model?.dispose?.(); } catch { }
  await loadModel('wasm'); post({ type: 'device', device });
}
// áudio de verdade: sem NaN e com algum som (alguns drivers de placa de vídeo devolvem zeros ou NaN)
function audible(a) {
  if (!(a instanceof Float32Array) || !a.length) return false;
  let peak = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v !== v || v === Infinity || v === -Infinity) return false; const x = v < 0 ? -v : v; if (x > peak) peak = x; }
  return peak > 0.005;
}

async function load(want, voiceName) {
  await lib();
  const gpu = want !== 'wasm' && await webgpu(), vn = voiceName || 'pf_dora';
  tok = await T.AutoTokenizer.from_pretrained(REPO, { progress_callback });
  if (gpu) { try { await loadModel('webgpu'); } catch (e) { await toCpu('não carregou (' + (e.message || e) + ')'); } }
  else await loadModel('wasm');
  await voice(vn);
  // aquece e confere se sai som de verdade
  const a = await synth('olˈa, tˈudʊ bˈAŋ.', vn, 1).catch(e => e);
  if (audible(a)) return;
  if (device !== 'webgpu') throw a instanceof Error ? a : new Error('o Kokoro gerou áudio mudo');
  await toCpu(a instanceof Error ? 'falhou (' + (a.message || a) + ')' : 'gerou áudio mudo');
  if (!audible(await synth('olˈa.', vn, 1))) throw new Error('o Kokoro gerou áudio mudo');
}

async function synth(ps, voiceName, speed) {
  const { input_ids } = tok(ps, { truncation: true });
  const n = input_ids.dims.at(-1), v = await voice(voiceName);
  const off = 256 * Math.min(Math.max(n - 2, 0), 509);
  const { waveform } = await model({ input_ids, style: new T.Tensor('float32', v.slice(off, off + 256), [1, 256]), speed: new T.Tensor('float32', [speed], [1]) });
  return new Float32Array(waveform.data);
}

const queue = []; let busy = false;
async function pump() {
  if (busy) return; busy = true;
  while (queue.length) {
    const job = queue.shift();
    if (job.id < cancelBelow) continue;
    const t0 = performance.now();
    try {
      let audio = await synth(job.ps, job.voice, job.speed).catch(e => e);
      if (!audible(audio) && device === 'webgpu') { await toCpu(audio instanceof Error ? 'falhou (' + (audio.message || audio) + ')' : 'gerou áudio mudo'); audio = await synth(job.ps, job.voice, job.speed); }
      if (audio instanceof Error) throw audio;
      if (!audible(audio)) throw new Error('áudio mudo');
      if (job.id >= cancelBelow) post({ type: 'audio', id: job.id, i: job.i, audio, sr: 24000, ms: Math.round(performance.now() - t0) }, [audio.buffer]);
    } catch (e) { post({ type: 'sayError', id: job.id, i: job.i, message: String(e.message || e) }); }
  }
  busy = false;
}

self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'init') {
    try { await load(m.device || 'auto', m.voice); post({ type: 'ready', device }); }
    catch (err) { post({ type: 'error', message: String(err.message || err) }); }
  } else if (m.type === 'voice') {
    voice(m.voice).catch(() => {});
  } else if (m.type === 'say') {
    if (!model) return post({ type: 'sayError', id: m.id, i: m.i, message: 'voz ainda carregando' });
    queue.push(m); pump();
  } else if (m.type === 'cancel') {
    cancelBelow = m.id + 1; queue.length = 0;
  }
};
