// O Paradee (a voz do Sigo) soma a fase da onda em precisão dupla, que o runtime do navegador não faz: do jeito que vem, ele nem
// abre ("Could not find an implementation for Cast(13)"). Aqui essas contas passam para precisão simples, logo depois do download.
// São 4 trechos do arquivo ONNX, trocados por outros do mesmo tamanho: o que sobra vira comentário vazio (62 00), e nada muda de lugar.

/** número solto em precisão dupla (tipo 0b, 8 bytes) → precisão simples (tipo 01, 4 bytes) */
const DOUBLE = '100b4a08', SINGLE = '10014a04', FILLER = '62006200';
const FIXES: [from: string, to: string][] = [
  ['0a02746f180b', '0a02746f1801'], // a conversão para precisão dupla
  [`${DOUBLE}0000000000c07240`, `${SINGLE}00009643${FILLER}`], // 300 amostras por quadro
  [`${DOUBLE}000000000070d740`, `${SINGLE}0080bb46${FILLER}`], // 24000 amostras por segundo
  [`${DOUBLE}0000000000000000`, `${SINGLE}00000000${FILLER}`], // 0, onde a fase começa
];
const bytesOf = (hex: string) => Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16));

/** Corrige o arquivo no lugar. Cada trecho tem de aparecer uma vez só: se não, o modelo mudou e a correção precisa ser revista. */
export function toSinglePrecision(file: Uint8Array): void {
  for (const [from, to] of FIXES) {
    const found = positionsOf(file, bytesOf(from));
    if (found.length !== 1) throw new Error(`o arquivo da voz não é o esperado (${found.length} vezes ${from})`);
    file.set(bytesOf(to), found[0]);
  }
}
function positionsOf(file: Uint8Array, wanted: Uint8Array): number[] {
  const found: number[] = [];
  for (let at = file.indexOf(wanted[0]); at >= 0; at = file.indexOf(wanted[0], at + 1)) if (wanted.every((byte, i) => file[at + i] === byte)) found.push(at);
  return found;
}
