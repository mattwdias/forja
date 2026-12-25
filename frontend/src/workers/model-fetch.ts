// Rede dos workers de voz: os downloads dos modelos (/ai/...) saem sem credenciais e sem cabeçalhos extras.
//
// Por quê (bug do Safari, dezembro de 2026): sem CDN, /ai redireciona para o Hugging Face e daí para a CDN dele,
// que responde "Access-Control-Allow-Origin: *". O pedido começa no mesmo site, então leva credenciais, e o Safari
// mantém isso depois do redirecionamento para outro site. CORS não aceita "*" com credenciais, e o Safari bloqueia:
// "Credentials flag is true" (no app: "Reconhecimento no aparelho falhou: Load failed"). O Chrome tira as
// credenciais no redirecionamento e não mostra o problema.
// Cabeçalhos fora da lista simples do CORS (como o "Range: bytes=0-0" que o Transformers.js manda para saber o
// tamanho do arquivo) exigiriam uma pré-checagem em cada salto, e o Safari também bloqueia isso com redirecionamento.
//
// Vale com ou sem CDN: modelo público não precisa de cookie nem de cabeçalho. Os testes estão em frontend/test/.

type Fetch = typeof globalThis.fetch;

/** cabeçalhos que um GET pode levar sem pré-checagem CORS */
const SIMPLE_HEADERS = new Set(['accept', 'accept-language', 'content-language']);

export function simpleHeadersOnly(headers?: HeadersInit): Headers {
  const simple = new Headers();
  new Headers(headers).forEach((value, name) => { if (SIMPLE_HEADERS.has(name.toLowerCase())) simple.set(name, value); });
  return simple;
}

/** Um fetch que trata os pedidos de <root>/ai/ e deixa os outros como estão. */
export function modelFetch(original: Fetch, root: string): Fetch {
  const base = root.replace(/\/+$/, '') + '/ai/';
  return (input, init) => {
    const request = input instanceof Request ? input : null, url = new URL(request?.url ?? String(input), base).href;
    if (!url.startsWith(base)) return original(input, init);
    return original(url, {
      ...init, method: init?.method ?? request?.method ?? 'GET',
      headers: simpleHeadersOnly(init?.headers ?? request?.headers), credentials: 'omit', mode: 'cors',
    });
  };
}
