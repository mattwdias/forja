// Os arquivos de IA da voz, que roda no aparelho: o runtime (Transformers.js + ONNX Runtime Web) e os modelos.
// O servidor baixa cada arquivo uma vez (Hugging Face e jsDelivr), guarda em data/ai e entrega daqui: os aparelhos não falam
// com serviços de fora e, na rede de casa, o download é rápido. Só passa o que está em shared/voice-models.ts, na revisão testada.
import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MODEL_REVISIONS, modelSource } from '../../../shared/voice-models.ts';
import { config } from '../config.ts';
import { messageOf, randomHex, sum } from '../lib/util.ts';

export function serveModelFiles(app: Express): void {
  app.get(/^(\/ai\/.+)$/, (req, res) => {
    const source = modelSource((req.params as Record<number, string>)[0] ?? '');
    if (!source) return void res.status(404).end();
    void serve(req, res, source.url, path.join(config.voiceModels, source.saved));
  });
}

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
