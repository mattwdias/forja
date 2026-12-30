// Identidade: o que a pessoa sustenta vem em grupos (com título). Dado antigo, uma lista simples de textos, vira um grupo sem título.
import type { Identity, ValueGroup } from '../../../shared/api.types.ts';

const clean = (items: unknown[]): string[] => items.map(item => String(item).trim()).filter(Boolean);

/** Aceita a forma antiga (lista de textos) ou a nova (grupos); devolve sempre grupos, sem os vazios. */
export function toGroups(raw: unknown): ValueGroup[] {
  if (!Array.isArray(raw)) return [];
  const loose = raw.filter(item => typeof item === 'string' || typeof item === 'number');
  const groups: ValueGroup[] = loose.length ? [{ title: '', items: clean(loose) }] : [];
  for (const item of raw) {
    if (item && typeof item === 'object') {
      const { title, items } = item as { title?: unknown; items?: unknown };
      const group = { title: String(title ?? '').trim(), items: clean(Array.isArray(items) ? items : []) };
      if (group.title || group.items.length) groups.push(group);
    }
  }
  return groups;
}

/** Cada item com o nome do grupo entre parênteses, para a IA: "Presença (para minha companheira)". */
export function sustainedTexts(groups: ValueGroup[]): string[] {
  return groups.flatMap(({ title, items }) => items.map(item => title ? `${item} (${title})` : item));
}

/** Lê o identity salvo, aceitando a forma antiga. */
export function identityOf(saved: Partial<Identity> | undefined): Identity {
  return { who_i_am: saved?.who_i_am ?? '', i_sustain: toGroups(saved?.i_sustain), i_reject: clean(Array.isArray(saved?.i_reject) ? saved.i_reject : []) };
}
