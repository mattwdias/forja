// O que nunca sai numa pesquisa na web, mesmo que o modelo escreva: e-mails, números de documento, cartão e telefone, e o nome completo da pessoa.
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g, LONG_NUMBER = /\+?\(?\d(?:[\s().\-/]*\d){7,}/g;
/** Datas e anos têm tantos números quanto um telefone, e fazem falta na busca. */
const DATES = /^(?:(?:\d{1,2}[/-]\d{1,2}[/-](?:19|20)\d\d|(?:19|20)\d\d(?:-\d\d-\d\d)?)[\s-]*)+$/;
const MAX = 200;

export function withoutPersonalData(query: string, { name }: { name: string }): string {
  const clean = query.replace(EMAIL, ' ').replace(LONG_NUMBER, number => DATES.test(number) ? number : ' '), fullName = name.trim();
  // só o primeiro nome é comum demais para tirar: sumiria de "Matheus Cunha, jogador"
  return (/\s/.test(fullName) ? clean.replaceAll(new RegExp(escape(fullName), 'gi'), ' ') : clean).replace(/\s+/g, ' ').trim().slice(0, MAX);
}
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
