// Os arquivos de IA da voz, que roda no aparelho: o runtime (Transformers.js + ONNX Runtime Web) e os modelos.
// O servidor baixa cada arquivo uma vez (Hugging Face e jsDelivr), guarda em data/ai e entrega daqui: os aparelhos não falam
// com serviços de fora e, na rede de casa, o download é rápido. Só passa o que está nas listas abaixo, na revisão testada.
import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from '../config.ts';
import { messageOf, randomHex, sum } from '../lib/util.ts';

export const TRANSFORMERS = '4.3.2';
const MODEL_REVISIONS: Record<string, string> = {
  'onnx-community/silero-vad': 'e71cae966052b992a7eca6b17738916ce0eca4ec',
  'onnx-community/whisper-tiny': 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7',
  'onnx-community/whisper-base': '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
  'onnx-community/whisper-small': '36050c46d777d46dc4b5f43f6d90574fc38f8732',
  'onnx-community/moonshine-base-ONNX': 'b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad',
  'onnx-community/wespeaker-voxceleb-resnet34-LM': '6a61a1833ff2583aabeba044f5c8221f00b67ceb',
  'eraldohug/Paradee-8M-PtBr': '413c93ca4bb77182e5c1962b7a8aded331da8a6a',
  'sahilmahendrakar/Paradee-8M-v1.3': 'b569f5efb789af5ba643a44af348427242ceb784',
};
const RUNTIME_FILES = [
  new RegExp(`^@huggingface/transformers@${TRANSFORMERS.replace(/\./g, '\\.')}/dist/transformers\\.min\\.js$`),
  /^onnxruntime-web@[\w.-]+\/dist\/ort-wasm-simd-threaded(\.asyncify|\.jsep|\.jspi)?\.(mjs|wasm)$/,
];

export function serveModelFiles(app: Express): void {
  app.get(/^\/ai\/hf\/([\w.-]+\/[\w.-]+)\/resolve\/[\w.%-]+\/(.+)$/, (req, res) => {
    const { 0: repo = '', 1: file = '' } = req.params as Record<number, string>, revision = MODEL_REVISIONS[repo];
    if (!revision || !isSafe(file)) return void res.status(404).end();
    void serve(req, res, `https://huggingface.co/${repo}/resolve/${revision}/${file}`, path.join(config.voiceModels, 'hf', repo, revision, file));
  });
  app.get(/^\/ai\/npm\/(.+)$/, (req, res) => {
    const { 0: file = '' } = req.params as Record<number, string>;
    if (!RUNTIME_FILES.some(allowed => allowed.test(file)) || hasParent(file)) return void res.status(404).end();
    void serve(req, res, `https://cdn.jsdelivr.net/npm/${file}`, path.join(config.voiceModels, 'npm', file));
  });
}
const hasParent = (file: string): boolean => file.split('/').includes('..');
const isSafe = (file: string): boolean => /^[\w.-]+(\/[\w.-]+)*$/.test(file) && !hasParent(file);

/** Quantos bytes de cada modelo já estão guardados aqui. */
export const cachedSize = (repo: string): number => sizeOf(path.join(config.voiceModels, 'hf', repo, MODEL_REVISIONS[repo] ?? ''));
export const cachedTotal = (): number => sum(Object.keys(MODEL_REVISIONS).map(cachedSize)) + sizeOf(path.join(config.voiceModels, 'npm'));
const sizeOf = (folder: string): number => !fs.existsSync(folder) ? 0 : sum(fs.readdirSync(folder, { withFileTypes: true, recursive: true })
  .filter(entry => entry.isFile() && !entry.name.endsWith('.part')).map(entry => fs.statSync(path.join(entry.parentPath, entry.name)).size));

/* ---------- entregar um arquivo ---------- */
const TYPES: Record<string, string> = { '.wasm': 'application/wasm', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json' };
const typeOf = (file: string): string => TYPES[path.extname(file)] ?? 'application/octet-stream';
const FOREVER = 'public, max-age=31536000, immutable';
/** Sem compressão: o fetch descompactaria sozinho, e o content-length (do compactado) não bateria. */
const PLAIN = { 'accept-encoding': 'identity', 'user-agent': 'sigo-server' };
const lengthOf = ({ headers }: globalThis.Response): number => headers.get('content-encoding') ? 0 : Number(headers.get('content-length')) || 0;

const downloading = new Map<string, Promise<void>>();
/** Endereços que deram 404: o Transformers.js pergunta por arquivos opcionais. */
const missing = new Set<string>();
const sendSaved = (res: Response, file: string): void => res.sendFile(file, { headers: { 'Content-Type': typeOf(file), 'Cache-Control': FOREVER } });

async function serve(req: Request, res: Response, url: string, file: string): Promise<void> {
  // na Lambda não há disco para guardar, e a resposta tem limite de tamanho: o aparelho baixa da origem, na mesma revisão
  if (config.onLambda) return res.set('Cache-Control', 'public, max-age=86400').redirect(302, url);
  try {
    if (fs.existsSync(file)) return sendSaved(res, file);
    if (missing.has(url)) return void res.status(404).end();
    if (req.headers.range || req.method === 'HEAD') return await passThrough(req, res, url);
    const busy = downloading.get(file);
    if (busy) {
      await busy.catch(() => {});
      return fs.existsSync(file) ? sendSaved(res, file) : void res.status(502).end();
    }
    const job = download(url, file, res);
    downloading.set(file, job);
    try { await job; } finally { downloading.delete(file); }
  } catch (error) {
    console.error('Voz: falha ao baixar', url, '-', messageOf(error));
    if (!res.headersSent) res.status(502).json({ error: { code: 'upstream_failed', message: `Não consegui baixar ${path.basename(file)}. O servidor precisa de internet na primeira vez.` } });
  }
}
function notFound(res: Response, url: string): void {
  missing.add(url);
  res.status(404).end();
}

/** Pedido parcial (o Transformers.js pede "bytes=0-0" só para saber o tamanho): repassa sem baixar tudo. */
async function passThrough(req: Request, res: Response, url: string): Promise<void> {
  const isHead = req.method === 'HEAD', upstream = await fetch(url, { method: isHead ? 'HEAD' : 'GET', headers: { ...PLAIN, ...(req.headers.range ? { range: req.headers.range } : {}) } });
  if (upstream.status === 404) return notFound(res, url);
  res.status(upstream.status).set({ 'Content-Type': typeOf(url), 'Cache-Control': 'no-store' });
  for (const name of ['content-range', 'accept-ranges']) if (upstream.headers.has(name)) res.set(name, upstream.headers.get(name)!);
  if (isHead && lengthOf(upstream)) res.set('Content-Length', String(lengthOf(upstream)));
  res.end(isHead ? undefined : Buffer.from(await upstream.arrayBuffer()));
}

/** Grava no disco e, ao mesmo tempo, entrega para quem pediu (com progresso de verdade). */
async function download(url: string, file: string, res: Response): Promise<void> {
  const upstream = await fetch(url, { headers: PLAIN });
  if (upstream.status === 404) return notFound(res, url);
  if (!upstream.ok || !upstream.body) throw new Error(`HTTP ${upstream.status} ao baixar ${url}`);
  const partial = `${file}.${randomHex(4)}.part`, total = lengthOf(upstream);
  let received = 0;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  res.status(200).set({ 'Content-Type': typeOf(file), 'Cache-Control': FOREVER, ...(total ? { 'Content-Length': String(total) } : {}) });
  try {
    await pipeline(Readable.fromWeb(upstream.body), async function* (chunks: AsyncIterable<Buffer>) {
      for await (const chunk of chunks) {
        received += chunk.length;
        // se quem pediu foi embora, o download continua: fica guardado para o próximo
        if (!res.destroyed && !res.write(chunk)) await new Promise(done => res.once('drain', done).once('close', done));
        yield chunk;
      }
    }, fs.createWriteStream(partial));
    if (total && received !== total) throw new Error(`download incompleto (${received} de ${total} bytes)`);
    fs.renameSync(partial, file);
    res.end();
  } catch (error) {
    fs.rmSync(partial, { force: true });
    res.destroy();
    throw error;
  }
}
