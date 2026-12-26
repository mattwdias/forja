import { Component, ElementRef, type OnDestroy, afterNextRender, computed, inject, output, signal } from '@angular/core';
import { StateService } from '../../service/state.service';
import { ICONS } from '../../ui/icon/icons';
import { type Layout, LAYOUTS, MAP_LINKS, MAP_NODES, type MapNode, PLAIN_XP, type Point } from './system-map.data';

const STEP_MS = 360, START_MS = 250;

/**
 * Diagrama de como os módulos se conectam, da identidade ao XP (ou ao Histórico, sem gamificação), com a IA em volta de tudo.
 * Desenha-se uma vez, passo a passo; com "reduzir movimento" fica parado, já completo.
 */
@Component({
  selector: 'sigo-system-map',
  host: { class: 'fmap pl-map', '[class.go]': 'playing()' },
  templateUrl: './system-map.html',
})
export class SystemMap implements OnDestroy {
  /** a pessoa tocou numa caixa */
  readonly opened = output<string>();
  protected readonly playing = signal(false);
  private readonly life = inject(StateService).life;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly timers: number[] = [];

  protected readonly drawings = computed(() => [this.draw('desktop'), this.draw('mobile')]);

  constructor() { afterNextRender(() => this.after(START_MS, () => this.play())); }
  ngOnDestroy(): void { this.timers.forEach(clearTimeout); }

  protected open(event: Event, screen: string): void { event.preventDefault(); this.opened.emit(screen); }

  private draw(layout: Layout) {
    const { width, height, box, badge } = LAYOUTS[layout], isOn = (id: string) => this.life().isOn(id);
    const { gamified } = this.life();
    const nodes = MAP_NODES.filter(node => !node.module || isOn(node.module)).map(node => (node.id === 'xp' && !gamified ? { ...node, ...PLAIN_XP } : node)), find = (id: string) => nodes.find(node => node.id === id);
    const links = MAP_LINKS.flatMap(link => {
      const from = find(link.from), to = find(link.to);
      return from && to ? [{ ...this.line(from, to, layout), label: (layout === 'mobile' && link.side) || (link.label === '+XP' && !gamified) ? '' : link.label, step: Math.max(from.step, to.step) }] : [];
    });
    return {
      layout, width, height, box, links, badge: isOn('assistant') ? badge : null, marker: `map-arrow-${layout}`,
      nodes: nodes.map(node => ({ ...node, path: ICONS[node.icon], x: node[layout][0], y: node[layout][1] })),
    };
  }

  /** A linha de uma caixa à outra, cortada na borda delas para a seta encostar, e onde vai o texto. */
  private line(from: MapNode, to: MapNode, layout: Layout) {
    const { box } = LAYOUTS[layout];
    const edge = ([x, y]: Point, [tx, ty]: Point): Point => {
      const dx = tx - x, dy = ty - y;
      const k = Math.min(dx ? (box.width / 2 + 4) / Math.abs(dx) : Infinity, dy ? (box.height / 2 + 4) / Math.abs(dy) : Infinity);
      return [x + dx * k, y + dy * k];
    };
    const [x1, y1] = edge(from[layout], to[layout]), [x2, y2] = edge(to[layout], from[layout]);
    const flat = Math.abs(y2 - y1) < 2, upright = Math.abs(x2 - x1) < Math.abs(y2 - y1), midX = (x1 + x2) / 2, midY = (y1 + y2) / 2;
    const falling = (x2 - x1) * (y2 - y1) > 0;
    // na horizontal o texto fica acima das caixas; na vertical, à direita; na diagonal, à direita do meio, do lado que a linha deixa livre
    return {
      path: `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`,
      anchor: flat ? 'middle' : 'start', labelX: flat ? midX : midX + (upright ? 8 : 12), labelY: flat ? midY - box.height / 2 - 9 : midY + (upright ? 4 : falling ? -6 : 16),
    };
  }

  private play(): void {
    this.playing.set(true);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // as bolinhas correm pelas linhas depois que cada linha se desenha (só no desenho visível: computador ou celular)
    this.element.querySelectorAll<SVGSVGElement>('.fm-svg').forEach(drawing => {
      if (!drawing.getBoundingClientRect().width) return;
      drawing.querySelectorAll<SVGElement>('.fm-p').forEach(ball => this.after((+ball.dataset['step']! + 1) * STEP_MS + START_MS, () =>
        ball.querySelectorAll<SVGAnimationElement>('animateMotion, animate').forEach(animation => animation.beginElement())));
    });
  }
  private after(ms: number, action: () => void): void { this.timers.push(window.setTimeout(action, ms)); }
}
