/** Elemento que tem de existir na página. */
export function find<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`falta ${selector} na página`);
  return element;
}

export const storage = {
  get(key: string): string { try { return localStorage.getItem(key) || ''; } catch { return ''; } },
  set(key: string, value: string): void { try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch { /* navegação privada */ } },
};
