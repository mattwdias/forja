import type { Frequency } from './api.types';

/** Sugestões do primeiro acesso. */
export const SUGGESTED_VALUES = ['Família', 'Saúde', 'Honestidade', 'Liberdade', 'Amizade', 'Fé', 'Coragem', 'Aprender sempre', 'Trabalho bem feito', 'Paz', 'Generosidade', 'Tempo para mim'];
export const SUGGESTED_VICES = ['Redes sociais de manhã', 'Pornografia', 'Scroll infinito', 'Apostas', 'Cigarro', 'Álcool', 'Doce', 'Apps de namoro'];
export const SUGGESTED_HABITS: { label: string; frequency: Frequency }[] = [
  { label: 'Meditar 10 min', frequency: 'daily' }, { label: 'Treinar', frequency: 'weekdays' }, { label: 'Ler 20 páginas', frequency: 'daily' },
  { label: 'Beber 2L de água', frequency: 'daily' }, { label: 'Banho gelado', frequency: 'daily' }, { label: 'Dormir antes das 23h', frequency: 'daily' },
  { label: 'Estudar 1h', frequency: 'times_per_week' }, { label: 'Arrumar a cama', frequency: 'daily' },
];
