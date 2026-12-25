import { clamp } from '../../../core/format';
import type { NoteGraph } from '../../../service/note.service';

export const MAP_WIDTH = 1100, MAP_HEIGHT = 640;
/** até onde um ponto pode ir a partir do centro, e a distância da câmera */
const REACH_X = 500, REACH_Y = 292, CAMERA_DISTANCE = 1600;

/** Câmera do mapa. `depth` vai de 0 (plano) a 1 (3D inteiro). */
export interface Camera { yaw: number; pitch: number; depth: number }
export interface MapEdge { from: number; to: number; kind: 'wiki' | 'link' }
/** Onde um ponto aparece na tela: `scale` e `opacity` diminuem com a distância. */
export interface Projected { x: number; y: number; z: number; scale: number; opacity: number }
interface Point { x: number; y: number; z: number }
class Body implements Point {
  vx = 0; vy = 0; vz = 0;
  constructor(public x: number, public y: number, public z = 0) {}
}

/**
 * Posições do mapa de notas, com o centro em (0, 0). O desenho plano sai de uma simulação de força (todos se repelem, as linhas puxam)
 * e o 3D parte dele e roda a mesma força em três eixos. Sem nada aleatório: o desenho é sempre o mesmo.
 */
export class GraphLayout {
  readonly edges: MapEdge[];
  /** vizinhos de cada ponto */
  readonly neighbors: Set<number>[];
  readonly radius: number[];
  private readonly flat: Point[];
  private readonly solid: Point[];
  /** o ponto mais longe do centro no 3D */
  private readonly extent: number;

  constructor(readonly graph: NoteGraph) {
    const index = new Map(graph.nodes.map((node, i) => [node.id, i]));
    this.edges = graph.edges.flatMap(({ from, to, kind }) => (index.has(from) && index.has(to) ? [{ from: index.get(from)!, to: index.get(to)!, kind }] : []));
    this.neighbors = graph.nodes.map(() => new Set());
    const degree = graph.nodes.map(() => 0);
    for (const { from, to } of this.edges) {
      this.neighbors[from].add(to);
      this.neighbors[to].add(from);
      degree[from]++;
      degree[to]++;
    }
    this.radius = graph.nodes.map((node, i) => (node.type === 'note' ? 7 + Math.min(8, degree[i] * 1.5) : 9));
    this.flat = this.layFlat();
    this.solid = this.laySolid();
    this.fillScreen();
    this.extent = Math.max(1, ...this.solid.map(point => Math.hypot(point.x, point.y, point.z)));
  }

  private layFlat(): Point[] {
    const bodies = this.graph.nodes.map((_, i) => new Body(Math.cos(i * 2.4) * (120 + i * 7 % 260), Math.sin(i * 2.4) * (90 + i * 5 % 200)));
    this.relax(bodies, 260, body => { body.vx -= body.x * .004; body.vy -= body.y * .006; }, body => {
      body.x = clamp(body.x, 40 - MAP_WIDTH / 2, MAP_WIDTH / 2 - 40);
      body.y = clamp(body.y, 30 - MAP_HEIGHT / 2, MAP_HEIGHT / 2 - 30);
    });
    return bodies;
  }
  /** Começa no plano, com uma profundidade pequena, e fica preso de leve ao lugar de lá. */
  private laySolid(): Point[] {
    const bodies = this.flat.map((point, i) => new Body(point.x, point.y, Math.sin(i * 1.7) * 60 + (i * 37 % 80) - 40));
    this.relax(bodies, 220, (body, i) => { body.vx += (this.flat[i].x - body.x) * .01; body.vy += (this.flat[i].y - body.y) * .01; body.vz -= body.z * .004; });
    // a força sozinha deixa o 3D achatado: vira um disco largo, da proporção da tela, que de frente ocupa a largura e de lado afina
    const spread = (axis: 'x' | 'y' | 'z') => Math.sqrt(bodies.reduce((total, body) => total + body[axis] ** 2, 0) / bodies.length) || 1;
    const stretchZ = spread('y') / spread('z'), stretchX = 1.7 * spread('y') / spread('x');
    for (const body of bodies) { body.z *= stretchZ; body.x *= stretchX; }
    return bodies;
  }
  /** Repulsão entre todos, mola nas linhas, e o puxão de quem chama. */
  private relax(bodies: Body[], steps: number, pull: (body: Body, i: number) => void, bound: (body: Body) => void = () => {}): void {
    for (let step = 0; step < steps; step++) {
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j], dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        const squared = dx * dx + dy * dy + dz * dz + .01, force = 6000 / squared / Math.sqrt(squared);
        push(a, b, dx * force, dy * force, dz * force);
      }
      for (const { from, to } of this.edges) {
        const a = bodies[from], b = bodies[to], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const distance = Math.hypot(dx, dy, dz) || 1, force = (distance - 150) * .02 / distance;
        push(a, b, dx * force, dy * force, dz * force);
      }
      bodies.forEach((body, i) => {
        pull(body, i);
        body.x += body.vx * .5; body.y += body.vy * .5; body.z += body.vz * .5;
        body.vx *= .6; body.vy *= .6; body.vz *= .6;
        bound(body);
      });
    }
    function push(a: Body, b: Body, x: number, y: number, z: number): void {
      // na repulsão o vetor vai de b para a; na mola, de a para b. Os dois empurram `a` no sentido do vetor
      a.vx += x; a.vy += y; a.vz += z;
      b.vx -= x; b.vy -= y; b.vz -= z;
    }
  }
  /** Tamanho que enche a tela girando sem inclinar; nos ângulos extremos quem afasta a câmera é o `project`. */
  private fillScreen(): void {
    let widest = .01;
    for (let yaw = 0; yaw < 6.3; yaw += .3)
      for (const { x, y } of this.turn({ yaw, pitch: 0, depth: 1 })) widest = Math.max(widest, Math.abs(x) / REACH_X, Math.abs(y) / REACH_Y);
    const scale = Math.min(1.2, 1 / widest);
    for (const point of this.solid) { point.x *= scale; point.y *= scale; point.z *= scale; }
  }

  /** Gira (yaw, depois pitch) e aplica a perspectiva. O centro continua em (0, 0). */
  private turn({ yaw, pitch, depth }: Camera): { x: number; y: number; z: number; scale: number }[] {
    const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw), cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
    return this.flat.map((flat, i) => {
      const solid = this.solid[i], x = flat.x + (solid.x - flat.x) * depth, y = flat.y + (solid.y - flat.y) * depth, z = solid.z * depth;
      const turnedX = x * cosYaw + z * sinYaw, turnedZ = z * cosYaw - x * sinYaw;
      const away = y * sinPitch + turnedZ * cosPitch, scale = CAMERA_DISTANCE / (CAMERA_DISTANCE + away);
      return { x: turnedX * scale, y: (y * cosPitch - turnedZ * sinPitch) * scale, z: away, scale };
    });
  }
  /** Onde cada ponto aparece. Se algum sairia da tela neste ângulo, encolhe tudo por igual (sem pulos ao girar). */
  project(camera: Camera): Projected[] {
    const points = this.turn(camera);
    const fit = Math.min(1, ...points.map(({ x, y }) => Math.min(REACH_X / Math.max(Math.abs(x), 1e-6), REACH_Y / Math.max(Math.abs(y), 1e-6))));
    return points.map(({ x, y, z, scale }) => ({
      x: MAP_WIDTH / 2 + x * fit, y: MAP_HEIGHT / 2 + y * fit, z, scale, opacity: clamp(1 - Math.max(0, z) / this.extent * .7, .3, 1),
    }));
  }
}
