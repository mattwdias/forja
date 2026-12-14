// Arquivos de IA da voz que roda no aparelho: o runtime (Transformers.js + ONNX Runtime Web) e os modelos.
// O servidor baixa cada arquivo uma vez (Hugging Face e jsDelivr), guarda em data/ai e entrega daqui.
// Assim os aparelhos não falam com serviços de fora e, na rede de casa, o download é rápido.
// Só passam os repositórios e pacotes da lista abaixo, com a revisão fixada (a que foi testada).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');

const DIR = process.env.FORJA_AI_DIR || path.join(__dirname, '..', '..', 'data', 'ai');
const TRANSFORMERS = '4.3.2';
const HF = {
  'onnx-community/silero-vad': 'e71cae966052b992a7eca6b17738916ce0eca4ec',
  'onnx-community/whisper-tiny': 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7',
  'onnx-community/whisper-base': '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
  'onnx-community/whisper-small': '36050c46d777d46dc4b5f43f6d90574fc38f8732',
  'onnx-community/Kokoro-82M-v1.0-ONNX': '1939ad2a8e416c0acfeecc08a694d14ef25f2231',
};
const NPM = [
  new RegExp(`^@huggingface/transformers@${TRANSFORMERS.replace(/\./g, '\\.')}/dist/transformers\\.min\\.js$`),
  /^onnxruntime-web@[\w.-]+\/dist\/ort-wasm-simd-threaded(\.asyncify|\.jsep|\.jspi)?\.(mjs|wasm)$/,
];
const SAFE_FILE = /^[\w.-]+(\/[\w.-]+)*$/;
const TYPES = { '.wasm': 'application/wasm', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json' };
const typeOf = f => TYPES[path.extname(f)] || 'application/octet-stream';
const IMMUTABLE = 'public, max-age=31536000, immutable';
// sem compressão: o fetch do Node descompactaria sozinho e o content-length (compactado) não bateria
const RAW = { 'accept-encoding': 'identity', 'user-agent': 'forja-server' };
const lengthOf = up => (up.headers.get('content-encoding') ? 0 : +up.headers.get('content-length') || 0);

const inflight = new Map(); // arquivo → download em andamento
const missing = new Set();  // URLs que deram 404 (o Transformers.js pergunta por arquivos opcionais)

function sendCached(res, file) {
  res.sendFile(file, { headers: { 'Content-Type': typeOf(file), 'Cache-Control': IMMUTABLE } });
}

// pedido parcial (o Transformers.js pede "bytes=0-0" só para saber o tamanho): repassa sem baixar tudo
async function passThrough(req, res, url) {
  const up = await fetch(url, { method: req.method === 'HEAD' ? 'HEAD' : 'GET', headers: req.headers.range ? { ...RAW, range: req.headers.range } : RAW });
  if (up.status === 404) { missing.add(url); return res.status(404).end(); }
  res.status(up.status);
  for (const h of ['content-range', 'accept-ranges']) { const v = up.headers.get(h); if (v) res.set(h, v); }
  res.set('Content-Type', typeOf(url)).set('Cache-Control', 'no-store');
  if (req.method === 'HEAD' || !up.body) { const n = lengthOf(up); if (n) res.set('Content-Length', String(n)); return res.end(); }
  res.end(Buffer.from(await up.arrayBuffer()));
}

// baixa do upstream gravando no disco e, ao mesmo tempo, entregando para quem pediu (com progresso real)
async function download(url, file, res) {
  const up = await fetch(url, { headers: RAW });
  if (up.status === 404) { missing.add(url); if (res) res.status(404).end(); return false; }
  if (!up.ok || !up.body) throw new Error(`HTTP ${up.status} ao baixar ${url}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${crypto.randomBytes(4).toString('hex')}.part`;
  const total = lengthOf(up);
  let gone = !res, got = 0;
  if (res) {
    res.status(200).set({ 'Content-Type': typeOf(file), 'Cache-Control': IMMUTABLE });
    if (total) res.set('Content-Length', String(total));
    res.on('close', () => { gone = true; });
  }
  const out = fs.createWriteStream(tmp), body = Readable.fromWeb(up.body);
  try {
    await new Promise((resolve, reject) => {
      body.on('data', chunk => {
        got += chunk.length;
        const waits = [];
        if (!out.write(chunk)) waits.push(new Promise(r => out.once('drain', r)));
        if (!gone && !res.write(chunk)) waits.push(new Promise(r => { res.once('drain', r); res.once('close', r); }));
        if (waits.length) { body.pause(); Promise.all(waits).then(() => body.resume()); }
      });
      body.on('end', resolve); body.on('error', reject); out.on('error', reject);
    });
    await new Promise((resolve, reject) => out.end(e => (e ? reject(e) : resolve())));
    if (total && got !== total) throw new Error(`download incompleto (${got} de ${total} bytes)`);
    fs.renameSync(tmp, file);
    if (!gone) res.end();
    return true;
  } catch (e) {
    out.destroy(); fs.rmSync(tmp, { force: true });
    if (res && res.headersSent) res.destroy();
    throw e;
  }
}

async function serve(req, res, url, file) {
  // na Lambda não há disco para guardar (e a resposta tem limite de tamanho): o aparelho baixa da origem,
  // na mesma revisão fixada. Com o CDN, /ai nem chega aqui: vem do S3 (bootstrap com MODELS=1).
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return res.set('Cache-Control', 'public, max-age=86400').redirect(302, url);
  try {
    if (fs.existsSync(file)) return sendCached(res, file);
    if (missing.has(url)) return res.status(404).end();
    if (req.headers.range || req.method === 'HEAD') return await passThrough(req, res, url);
    const busy = inflight.get(file);
    if (busy) { await busy.catch(() => {}); return fs.existsSync(file) ? sendCached(res, file) : res.status(502).end(); }
    const job = download(url, file, res);
    inflight.set(file, job);
    try { await job; } finally { inflight.delete(file); }
  } catch (e) {
    console.error('Voz: falha ao baixar', url, '-', e.message);
    if (!res.headersSent) res.status(502).json({ error: { code: 'upstream_failed', message: `Não consegui baixar ${path.basename(file)}. O servidor precisa de internet na primeira vez.` } });
  }
}

function mount(app) {
  app.get(/^\/ai\/hf\/([\w.-]+\/[\w.-]+)\/resolve\/[\w.%-]+\/(.+)$/, (req, res) => {
    const repo = req.params[0], f = req.params[1], rev = HF[repo];
    if (!rev || !SAFE_FILE.test(f) || f.split('/').includes('..')) return res.status(404).end();
    serve(req, res, `https://huggingface.co/${repo}/resolve/${rev}/${f}`, path.join(DIR, 'hf', repo, rev, ...f.split('/')));
  });
  app.get(/^\/ai\/npm\/(.+)$/, (req, res) => {
    const p = req.params[0];
    if (!NPM.some(re => re.test(p)) || p.split('/').includes('..')) return res.status(404).end();
    serve(req, res, `https://cdn.jsdelivr.net/npm/${p}`, path.join(DIR, 'npm', ...p.split('/')));
  });
}

// quanto de cada repositório já está guardado no servidor
function cached() {
  const size = d => { let n = 0; if (!fs.existsSync(d)) return 0; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); n += e.isDirectory() ? size(p) : e.name.endsWith('.part') ? 0 : fs.statSync(p).size; } return n; };
  return Object.fromEntries(Object.entries(HF).map(([repo, rev]) => [repo, size(path.join(DIR, 'hf', repo, rev))]).concat([['runtime', size(path.join(DIR, 'npm'))]]));
}

module.exports = { mount, cached, TRANSFORMERS, HF, DIR };
