/** Zip mínimo, sem biblioteca: gera o backup com as notas em arquivos e lê o backup.json de volta. */
export interface ZipFile { name: string; data: string }
type Field = [offset: number, value: number, bytes: 2 | 4];

const LOCAL_HEADER = 0x04034b50, CENTRAL_HEADER = 0x02014b50, END_OF_DIRECTORY = 0x06054b50;
const VERSION = 20, UTF8_NAMES = 0x0800, STORED = 0, DEFLATED = 8;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

type Bytes = Uint8Array<ArrayBuffer>;
const pipe = async (bytes: Bytes, transform: ReadableWritablePair<Uint8Array<ArrayBuffer>, BufferSource>): Promise<Bytes> =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer());

function header(size: number, fields: Field[]): Bytes {
  const view = new DataView(new ArrayBuffer(size));
  for (const [offset, value, bytes] of fields) if (bytes === 4) view.setUint32(offset, value, true); else view.setUint16(offset, value, true);
  return new Uint8Array(view.buffer);
}

export async function createZip(files: ZipFile[]): Promise<Blob> {
  const encoder = new TextEncoder(), contents: Bytes[] = [], directory: Bytes[] = [], now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name), raw = encoder.encode(file.data), crc = crc32(raw);
    const packed = raw.length > 64 ? await pipe(raw, new CompressionStream('deflate-raw')) : raw;
    const [method, body] = packed.length < raw.length ? [DEFLATED, packed] : [STORED, raw];
    contents.push(header(30, [
      [0, LOCAL_HEADER, 4], [4, VERSION, 2], [6, UTF8_NAMES, 2], [8, method, 2], [10, time, 2], [12, date, 2],
      [14, crc, 4], [18, body.length, 4], [22, raw.length, 4], [26, name.length, 2],
    ]), name, body);
    directory.push(header(46, [
      [0, CENTRAL_HEADER, 4], [4, VERSION, 2], [6, VERSION, 2], [8, UTF8_NAMES, 2], [10, method, 2], [12, time, 2], [14, date, 2],
      [16, crc, 4], [20, body.length, 4], [24, raw.length, 4], [28, name.length, 2], [42, offset, 4],
    ]), name);
    offset += 30 + name.length + body.length;
  }
  const size = directory.reduce((total, part) => total + part.length, 0);
  const end = header(22, [[0, END_OF_DIRECTORY, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, offset, 4]]);
  return new Blob([...contents, ...directory, end], { type: 'application/zip' });
}

/** Texto do arquivo pedido, na raiz ou em qualquer pasta do zip. */
export async function readFromZip(buffer: ArrayBuffer, wanted: string): Promise<string> {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer), decoder = new TextDecoder();
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== END_OF_DIRECTORY) end--;
  if (end < 0) throw new Error('não é um .zip');
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (view.getUint32(at, true) !== CENTRAL_HEADER) throw new Error('zip corrompido');
    const nameLength = view.getUint16(at + 28, true), name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if ((name === wanted || name.endsWith('/' + wanted)) && !name.startsWith('__MACOSX/')) {
      const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true), body = bytes.slice(start, start + size);
      if (method === STORED) return decoder.decode(body);
      if (method === DEFLATED) return decoder.decode(await pipe(body, new DecompressionStream('deflate-raw')));
      throw new Error('compressão do zip não suportada');
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw new Error(`${wanted} não está no zip`);
}
