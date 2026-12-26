import { missionLine } from '../missions';
import { EN, LOCALE } from './language';

/**
 * O app é escrito em português. Em inglês, esta classe troca o texto já desenhado na tela pelo dicionário
 * (en.dictionary.ts): nós de texto e os atributos placeholder, title, aria-label e alt.
 * O que a pessoa escreveu fica de fora: `translate="no"`, notas, conversa e diário, e o valor dos campos.
 * O que apareceu sem tradução fica em `missing` (no console: `sigoTranslator.missing`).
 */
class Translator {
  readonly missing = new Set<string>();
  /** textos que já estão em inglês: não são procurados de novo */
  private readonly done = new Set<string>();
  private readonly exact = new Map<string, string>();
  private readonly phrases: [RegExp, string][] = [];

  /** Baixa o dicionário (só em inglês) e passa a traduzir a página. */
  async start(): Promise<void> {
    if (!EN) return;
    const { EN_DICTIONARY, EN_PHRASES } = await import('./en.dictionary');
    this.phrases.push(...EN_PHRASES);
    for (const line of EN_DICTIONARY.split('\n')) {
      this.learn(line);
      const mission = missionLine(line);
      if (mission) this.learn(mission);
    }
    this.ignoreDateNames();
    this.translateTree(document.body);
    new MutationObserver(changes => this.onChanges(changes)).observe(document.body, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: TRANSLATED_ATTRIBUTES,
    });
    (window as unknown as { sigoTranslator: Translator }).sigoTranslator = this;
  }

  /** Traduz um texto que não vai para a tela (voz, título da aba, prompt). Em português, devolve o mesmo texto. */
  text(source: string): string {
    if (!EN || !source) return source;
    const key = normalize(source), translated = this.find(key);
    if (translated == null) { this.note(key); return source; }
    this.done.add(normalize(translated));
    if (translated.includes('<')) translated.split(/<[^>]*>/).forEach(part => this.done.add(normalize(part)));
    return keepEdges(source, translated);
  }

  private learn(line: string): void {
    const cut = line.indexOf(' = ');
    if (cut <= 0) return;
    const pt = line.slice(0, cut).trim(), en = line.slice(cut + 3).trim();
    if (!pt.includes('{}')) { this.exact.set(pt, en); return; }
    const escape = (x: string) => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/#/g, '(\\d+(?:[.,:]\\d+)*)');
    const pattern = new RegExp('^' + pt.split('{}').map(escape).join('(.+?)') + '$');
    let group = 0;
    this.phrases.push([pattern, en.replace(/\{\}|#/g, () => '$' + (++group))]);
  }

  /** Nomes de meses e dias já saem em inglês do navegador. */
  private ignoreDateNames(): void {
    for (let month = 0; month < 12; month++) {
      const date = new Date(2026, month, 1);
      for (const part of [{ month: 'long' }, { month: 'short' }, { weekday: 'long' }, { weekday: 'short' }] as const)
        this.done.add(date.toLocaleDateString(LOCALE, part));
    }
  }

  /** Tradução de um texto normalizado, ou null se não houver. */
  private find(key: string): string | null {
    if (!key || this.done.has(key)) return null;
    const hit = this.exact.get(key);
    if (hit != null) return hit;
    if (/\d/.test(key)) {
      const numbers = key.match(NUMBERS) ?? [], withNumbers = this.exact.get(key.replace(NUMBERS, '#'));
      if (withNumbers != null) { let i = 0; return withNumbers.replace(/#/g, () => numbers[i++] ?? '#'); }
    }
    for (const [pattern, to] of this.phrases) if (pattern.test(key)) return key.replace(pattern, to);
    // texto composto ("Almoço · 12:00", "Raro · fechada. 30 vontades vencidas"): traduz parte por parte
    for (const separator of [' · ', '. ', ': ', ' — ']) {
      const joined = key.includes(separator) ? this.findParts(key.split(separator), separator) : null;
      if (joined != null) return joined;
    }
    return null;
  }

  private findParts(parts: string[], separator: string): string | null {
    let complete = true;
    const translated = parts.map(part => {
      const text = part.trim();
      if (!text || !WORDS.test(text)) return part;
      const hit = this.find(text);
      if (hit != null) return hit;
      if (LOOKS_PORTUGUESE.test(text)) complete = false; else this.note(text);
      return part;
    });
    return complete ? translated.join(separator) : null;
  }

  private note(key: string): void {
    if (key && !this.done.has(key) && WORDS.test(key)) this.missing.add(key);
  }

  private onChanges(changes: MutationRecord[]): void {
    for (const change of changes) {
      if (change.type === 'childList') { change.addedNodes.forEach(node => this.translateTree(node)); continue; }
      if (isUserText(change.target)) continue;
      if (change.type === 'attributes') this.translateAttributes(change.target as Element);
      else this.translateText(change.target as Text);
    }
  }

  private translateTree(root: Node): void {
    if (root instanceof Text) { if (!isUserText(root)) this.translateText(root); return; }
    if (!(root instanceof Element) || isUserText(root)) return;
    this.translateAttributes(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node => {
      if (!(node instanceof Element) || !isExcluded(node)) return NodeFilter.FILTER_ACCEPT;
      if (FIELDS.has(node.tagName)) this.translateAttributes(node);
      return NodeFilter.FILTER_REJECT;
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      node instanceof Text ? this.translateText(node) : this.translateAttributes(node as Element);
  }

  private translateText(node: Text): void {
    const value = node.nodeValue;
    if (!value || !/[A-Za-zÀ-ú]/.test(value)) return;
    const next = this.replace(value);
    if (next != null && next !== value) node.nodeValue = next;
  }

  private translateAttributes(element: Element): void {
    for (const name of TRANSLATED_ATTRIBUTES) {
      const value = element.getAttribute(name);
      const next = value ? this.replace(value) : null;
      if (next != null && next !== value) element.setAttribute(name, next);
    }
  }

  private replace(value: string): string | null {
    const key = normalize(value);
    if (this.done.has(key)) return null;
    const translated = this.find(key);
    if (translated == null) { this.note(key); return null; }
    this.done.add(normalize(translated));
    return keepEdges(value, translated);
  }
}

const NUMBERS = /\d+(?:[.,:]\d+)*/g;
const WORDS = /[A-Za-zÀ-ú]{2,}/;
const LOOKS_PORTUGUESE = /[ãõçáéíóúâêôà]|\b(de|do|da|dos|das|não|você|seu|sua|para|com|uma|hoje|dia|dias|meta|metas|hábito|hábitos|nota|notas|ainda|sem|mais|mês|semana)\b/i;
const TRANSLATED_ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'NOSCRIPT']);
const FIELDS = new Set(['TEXTAREA', 'INPUT']);
const USER_TEXT = '[translate=no], .md, .as-b.me, .dy-ex, .dy-today, .dy-lore';

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
const keepEdges = (source: string, text: string) => source.match(/^\s*/)![0] + text + source.match(/\s*$/)![0];
const isExcluded = (element: Element) =>
  SKIPPED.has(element.tagName) || (element as HTMLElement).isContentEditable || element.matches(USER_TEXT);

function isUserText(node: Node): boolean {
  for (let element = node instanceof Element ? node : node.parentElement; element; element = element.parentElement)
    if (isExcluded(element) && !(element === node && FIELDS.has(element.tagName))) return true;
  return false;
}

export const translator = new Translator();
/** Atalho de `translator.text`: use em texto que não é desenhado na página. */
export const t = (source: string) => translator.text(source);
