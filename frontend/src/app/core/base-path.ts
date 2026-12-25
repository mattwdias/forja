/** Prefixo do endereço do app: '' no computador e no CDN; '/prod' quando o site vem direto do API Gateway. */
export const BASE_PATH = location.pathname.replace(/\/[^/]*$/, '');
/** Endereço que a API devolve (/media/…) com o prefixo do app; links de fora ficam como estão. */
export const mediaUrl = (url: string | null | undefined) => (url && /^\/(?!\/)/.test(url) ? BASE_PATH + url : url ?? '');
