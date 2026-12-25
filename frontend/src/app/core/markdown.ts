export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

export interface MarkdownOptions {
  /** página do app para onde vão os links de tela (#/metas); vazio = esta mesma */
  appPage?: string;
}

const HEADING = /^(#{1,6})\s+(.*)/, FENCE = /^```/, RULE = /^(-{3,}|\*{3,})\s*$/, QUOTE = /^>\s?/;
const ROW = /^\|.*\|\s*$/, ROW_SEPARATOR = /^\|[\s:|-]+\|\s*$/, ITEM = /^(\s*)(?:[-*+•]|(\d+)[.)])\s+(.*)/;
const BLOCK_START = /^(#{1,6}\s|>|```|\s*([-*+•]|\d+[.)])\s|\|)/;

/**
 * Markdown em HTML: títulos, listas, tarefas, citações, tabelas, código e links, inclusive [[Título]] entre notas
 * (vira <a class="wiki" title="Título">). Tudo é escapado antes: HTML escrito na nota aparece como texto.
 */
export function markdownToHtml(source: string, options: MarkdownOptions = {}): string {
  return new MarkdownRenderer(source, options).render();
}

class MarkdownRenderer {
  private readonly lines: string[];
  private position = 0;

  constructor(source: string, private readonly options: MarkdownOptions) { this.lines = source.replace(/\r/g, '').split('\n'); }

  render(): string {
    const blocks: string[] = [];
    while (this.position < this.lines.length) { if (this.line.trim()) blocks.push(this.block()); else this.position++; }
    return blocks.join('\n');
  }

  private get line(): string { return this.lines[this.position] ?? ''; }
  private get ended(): boolean { return this.position >= this.lines.length; }
  /** Consome as linhas seguintes enquanto `matches` valer. */
  private take(matches: (line: string) => boolean): string[] {
    const taken: string[] = [];
    while (!this.ended && matches(this.line)) taken.push(this.lines[this.position++]);
    return taken;
  }

  private block(): string {
    const heading = HEADING.exec(this.line);
    if (heading) { this.position++; return `<h${heading[1].length}>${this.inline(heading[2])}</h${heading[1].length}>`; }
    if (FENCE.test(this.line)) return this.code();
    if (RULE.test(this.line)) { this.position++; return '<hr>'; }
    if (QUOTE.test(this.line)) return `<blockquote>${markdownToHtml(this.take(line => QUOTE.test(line)).map(line => line.replace(QUOTE, '')).join('\n'), this.options)}</blockquote>`;
    if (ROW.test(this.line) && ROW_SEPARATOR.test(this.lines[this.position + 1] ?? '')) return this.table();
    if (ITEM.test(this.line)) return this.list();
    const paragraph = [this.lines[this.position++], ...this.take(line => !!line.trim() && !BLOCK_START.test(line))];
    return `<p>${paragraph.map(line => this.inline(line)).join('<br>')}</p>`;
  }

  private code(): string {
    this.position++;
    const code = this.take(line => !FENCE.test(line));
    this.position++;
    return `<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`;
  }

  private table(): string {
    const cells = (row: string, tag: 'th' | 'td') => `<tr>${row.trim().replace(/^\||\|$/g, '').split('|').map(cell => `<${tag}>${this.inline(cell.trim())}</${tag}>`).join('')}</tr>`;
    const [head] = this.lines.slice(this.position, this.position += 2), rows = this.take(line => ROW.test(line));
    return `<div class="mdtable"><table><thead>${cells(head, 'th')}</thead><tbody>${rows.map(row => cells(row, 'td')).join('')}</tbody></table></div>`;
  }

  private list(): string {
    const tag = ITEM.exec(this.line)![2] ? 'ol' : 'ul', items: string[] = [];
    for (let item = ITEM.exec(this.line); item && !this.ended; item = ITEM.exec(this.line)) {
      this.position++;
      // linha recuada sem marcador continua o item de cima
      const text = [item[3], ...this.take(line => /^\s+\S/.test(line) && !ITEM.test(line)).map(line => line.trim())].join(' ');
      items.push(`<li${item[1].length >= 2 ? ' class="sub"' : ''}>${this.item(text)}</li>`);
    }
    return `<${tag}>${items.join('')}</${tag}>`;
  }
  private item(text: string): string {
    const task = /^\[([ xX])\]\s+(.*)$/.exec(text);
    if (!task) return this.inline(text);
    const done = task[1] !== ' ';
    return `<span class="tk${done ? ' on' : ''}">${done ? '✓' : ''}</span>${this.inline(task[2])}`;
  }

  private inline(text: string): string {
    return escapeHtml(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, title: string, label?: string) => `<a href="#" class="wiki" title="${title.trim()}">${(label ?? title).trim()}</a>`)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/\[([^\]]+)\]\((#\/[^)\s]*)\)/g, `<a href="${this.options.appPage ?? ''}$2">$1</a>`)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>');
  }
}
