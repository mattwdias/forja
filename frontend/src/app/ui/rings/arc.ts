import { clamp } from '../../core/format';

/** Conta de um arco que anima do valor anterior para o novo (variáveis --C, --from e --off do hxArc). */
export class Arc {
  readonly length: number;
  readonly from: string;
  readonly offset: string;
  readonly value: number;

  constructor(readonly radius: number, value: number, previous: number) {
    this.length = 2 * Math.PI * radius;
    this.value = clamp(value || 0, 0, 1);
    this.from = (this.length * (1 - previous)).toFixed(1);
    this.offset = (this.length * (1 - this.value)).toFixed(1);
  }
  get dash(): string { return this.length.toFixed(1); }
  /** Ponto do arco na posição do valor, num desenho de centro `center`. */
  tip(center: number): { x: string; y: string } {
    const angle = this.value * 2 * Math.PI - Math.PI / 2;
    return { x: (center + this.radius * Math.cos(angle)).toFixed(1), y: (center + this.radius * Math.sin(angle)).toFixed(1) };
  }
}
