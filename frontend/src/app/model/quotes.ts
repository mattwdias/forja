import { daysBetween, today } from '../core/dates';

export interface Quote { text: string; author: string }
const QUOTES: Quote[] = [
  { text: 'A sorte é o que acontece quando a preparação encontra a oportunidade.', author: 'Sêneca' },
  { text: 'Somos o que fazemos repetidamente.', author: 'Will Durant, sobre Aristóteles' },
  { text: 'Você tem poder sobre sua mente, não sobre os eventos.', author: 'Marco Aurélio' },
  { text: 'Não é porque as coisas são difíceis que não ousamos; é porque não ousamos que são difíceis.', author: 'Sêneca' },
  { text: 'Quem conquista a si mesmo é mais forte que quem conquista mil batalhas.', author: 'Provérbio budista' },
  { text: 'A disciplina é a ponte entre metas e realizações.', author: 'Jim Rohn' },
  { text: 'Primeiro diga a si mesmo o que você quer ser; depois faça o que tem de fazer.', author: 'Epicteto' },
  { text: 'A dor da disciplina pesa gramas; a do arrependimento, toneladas.', author: 'Jim Rohn' },
];

/** Uma frase por dia, na ordem da lista. */
export function quoteOfTheDay(): Quote { return QUOTES[((daysBetween('2026-01-01', today()) % QUOTES.length) + QUOTES.length) % QUOTES.length]; }
