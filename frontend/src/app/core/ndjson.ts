/** Lê uma resposta em NDJSON (um JSON por linha) conforme ela chega. */
export async function readLines<T>(body: ReadableStream<Uint8Array>, onLine: (line: T) => void): Promise<void> {
  const reader = body.getReader(), decoder = new TextDecoder();
  let pending = '';
  for (;;) {
    const { value, done } = await reader.read();
    pending += decoder.decode(value, { stream: !done });
    const parts = pending.split('\n');
    pending = done ? '' : parts.pop()!;
    for (const part of parts) if (part.trim()) onLine(JSON.parse(part) as T);
    if (done) return;
  }
}
