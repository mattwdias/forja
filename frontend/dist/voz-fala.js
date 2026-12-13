// Fala da Forja (Web Worker): Kokoro 82M com vozes em pt-BR (Dora, Alex, Santa), no aparelho.
// Recebe frases já em fonemas (o servidor converte com o eSpeak NG) e devolve o áudio a 24 kHz,
// uma frase de cada vez: a página começa a tocar a primeira enquanto as próximas são geradas.
const TF = '/ai/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const REPO = 'onnx-community/Kokoro-82M-v1.0-ONNX';

let T = null, model = null, tok = null, device = 'wasm', cancelBelow = 0;
const voices = new Map();
const post = (m, t) => self.postMessage(m, t || []);

async function lib() {
  if (T) return T;
  T = await import(TF);
  const { env } = T;
  env.allowLocalModels = false;
  env.remoteHost = location.origin + '/ai/hf/';
  const w = env.backends?.onnx?.wasm;
  if (w && w.wasmPaths && typeof w.wasmPaths === 'object') for (const k of Object.keys(w.wasmPaths)) w.wasmPaths[k] = String(w.wasmPaths[k]).replace('https://cdn.jsdelivr.net/npm/', location.origin + '/ai/npm/');
  return T;
}
async function webgpu() { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; } }

// voz = vetor de estilo (510 × 256 floats), meio MB; guardado no cache do navegador
async function voice(name) {
  if (voices.has(name)) return voices.get(name);
  const url = `${location.origin}/ai/hf/${REPO}/resolve/main/voices/${name}.bin`;
  let buf = null, cache = null;
  try { cache = await caches.open('forja-voz'); const hit = await cache.match(url); if (hit) buf = await hit.arrayBuffer(); } catch { }
  if (!buf) {
    const r = await fetch(url); if (!r.ok) throw new Error(`voz ${name} indisponível (${r.status})`);
    buf = await r.arrayBuffer();
    try { if (cache) await cache.put(url, new Response(buf.slice(0))); } catch { }
  }
  const v = new Float32Array(buf); voices.set(name, v); return v;
}

async function load(want, voiceName) {
  await lib();
  const gpu = want !== 'wasm' && await webgpu();
  const progress_callback = p => { if (p.status === 'progress' || p.status === 'done') post({ type: 'progress', who: 'tts', file: p.file, loaded: p.loaded ?? p.total ?? 0, total: p.total ?? 0 }); };
  tok = await T.AutoTokenizer.from_pretrained(REPO, { progress_callback });
  // na placa de vídeo o fp32 é o que soa certo; no processador o q8 (92 MB) é leve e rápido
  try { model = await T.StyleTextToSpeech2Model.from_pretrained(REPO, { device: gpu ? 'webgpu' : 'wasm', dtype: gpu ? 'fp32' : 'q8', progress_callback }); device = gpu ? 'webgpu' : 'wasm'; }
  catch (e) { if (!gpu) throw e; post({ type: 'warn', message: 'WebGPU falhou na voz, usando o processador: ' + (e.message || e) }); model = await T.StyleTextToSpeech2Model.from_pretrained(REPO, { device: 'wasm', dtype: 'q8', progress_callback }); device = 'wasm'; }
  await voice(voiceName || 'pf_dora');
  await synth('olˈa.', voiceName || 'pf_dora', 1); // aquece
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
    try { const audio = await synth(job.ps, job.voice, job.speed); if (job.id >= cancelBelow) post({ type: 'audio', id: job.id, i: job.i, audio, sr: 24000, ms: Math.round(performance.now() - t0) }, [audio.buffer]); }
    catch (e) { post({ type: 'sayError', id: job.id, i: job.i, message: String(e.message || e) }); }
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
