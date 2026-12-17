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

// cabeçalhos que um GET pode levar sem pré-checagem CORS
export const SIMPLES = new Set(['accept', 'accept-language', 'content-language']);

export function soSimples(headers) {
  const out = new Headers();
  for (const [k, v] of new Headers(headers || undefined)) if (SIMPLES.has(k.toLowerCase())) out.set(k, v);
  return out;
}

// devolve um fetch que trata os pedidos de <root>/ai/ e deixa os outros como estão
export function fetchModelos(fetch0, root) {
  const base = String(root).replace(/\/+$/, '') + '/ai/';
  return (input, init) => {
    const isReq = typeof Request !== 'undefined' && input instanceof Request;
    const url = new URL(isReq ? input.url : String(input), base).href;
    if (!url.startsWith(base)) return fetch0(input, init);
    const o = { ...(init || {}) };
    if (isReq && !o.method) o.method = input.method;
    o.headers = soSimples(o.headers || (isReq ? input.headers : undefined));
    o.credentials = 'omit';
    o.mode = 'cors';
    return fetch0(url, o);
  };
}
