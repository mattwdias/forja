import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { clamp } from '../../../core/format';
import type { NoteGraph, NoteLinkType } from '../../../model/api.types';
import { LINK_KIND, LINK_TYPES } from '../../../model/note-links';
import { StateService } from '../../../service/state.service';
import { Empty } from '../../../ui/empty/empty';
import { Icon } from '../../../ui/icon/icon';
import { NotesStore } from '../notes-store.service';
import { type Camera, GraphLayout, MAP_HEIGHT, MAP_WIDTH } from './graph-layout';

/** O que a legenda apaga: um tipo de ponto ou as citações no texto. */
type MapPart = NoteLinkType | 'wiki';
const HIDDEN_KEY = 'forja.mapOff';
const TURN_SPEED = .008, MAX_TILT = .7, DRAG_START_PX = 5, MORPH_MS = 700, LABEL_CHARS = 26, FONT_SIZE = 11;

/** Mapa das ligações entre notas e o resto do sistema. Plano no começo; arrastar infla para 3D e gira. */
@Component({ selector: 'sigo-notes-map', imports: [Empty, Icon], templateUrl: './notes-map.html' })
export class NotesMap {
  readonly graph = input.required<NoteGraph>();
  private readonly notes = inject(NotesStore);
  private readonly life = inject(StateService).life;
  protected readonly width = MAP_WIDTH;
  protected readonly height = MAP_HEIGHT;

  private readonly layout = computed(() => new GraphLayout(this.graph()));
  private readonly camera = signal<Camera>({ yaw: 0, pitch: 0, depth: 0 });
  private readonly points = computed(() => this.layout().project(this.camera()));
  /** está em 3D, ou indo para lá */
  protected readonly solid = signal(false);
  protected readonly hovered = signal<number | null>(null);
  private readonly hidden = signal<ReadonlySet<MapPart>>(new Set(readHidden()));

  constructor() { inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame)); }

  /* ---------- desenho ---------- */
  protected readonly legend = computed(() => {
    const present = new Set(this.graph().nodes.map(node => node.type)), hidden = this.hidden();
    return [
      ...LINK_TYPES.filter(type => present.has(type)).map(type => ({ type: type as MapPart, label: this.life().named(LINK_KIND[type].label), title: this.life().named(LINK_KIND[type].label), color: LINK_KIND[type].color as string | null })),
      { type: 'wiki' as MapPart, label: 'citada no texto', title: 'citações no texto', color: null },
    ].map(item => ({ ...item, off: hidden.has(item.type) }));
  });
  private readonly dimmed = computed(() => this.graph().nodes.map(node => this.hidden().has(node.type)));

  protected readonly lines = computed(() => {
    const { nodes } = this.graph(), points = this.points(), dimmed = this.dimmed(), hovered = this.hovered();
    return this.layout().edges.map(({ from, to, kind }) => {
      const a = points[from], b = points[to], wiki = kind === 'wiki';
      return {
        wiki, x1: a.x.toFixed(1), y1: a.y.toFixed(1), x2: b.x.toFixed(1), y2: b.y.toFixed(1), opacity: Math.min(a.opacity, b.opacity).toFixed(2),
        color: wiki ? 'rgba(255,255,255,.22)' : LINK_KIND[nodes[to].type].color,
        dim: dimmed[from] || dimmed[to] || (wiki && this.hidden().has('wiki')), on: hovered === from || hovered === to,
      };
    });
  });
  /** De trás para a frente. */
  protected readonly dots = computed(() => {
    const { nodes } = this.graph(), layout = this.layout(), points = this.points(), dimmed = this.dimmed(), hovered = this.hovered();
    const near = hovered === null ? null : layout.neighbors[hovered];
    return points.map((point, index) => {
      const node = nodes[index], radius = layout.radius[index] * point.scale;
      return {
        index, z: point.z, x: point.x.toFixed(1), y: point.y.toFixed(1), radius: radius.toFixed(1), textY: (point.y + radius + 13).toFixed(1),
        fontSize: (FONT_SIZE * clamp(point.scale, .85, 1.25)).toFixed(1), opacity: point.opacity.toFixed(2),
        textOpacity: clamp((point.opacity - .55) / .3, 0, 1).toFixed(2), // o nome de quem está no fundo some
        note: node.type === 'note', color: LINK_KIND[node.type].color, dim: dimmed[index], on: hovered === index || !!near?.has(index),
        label: node.label.length > LABEL_CHARS ? node.label.slice(0, LABEL_CHARS - 1) + '…' : node.label, title: `${this.life().named(LINK_KIND[node.type].label)}: ${node.label}`,
      };
    }).sort((a, b) => b.z - a.z);
  });

  protected toggle(part: MapPart): void {
    const hidden = new Set(this.hidden());
    if (!hidden.delete(part)) hidden.add(part);
    this.hidden.set(hidden);
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden])); } catch { /* navegação privada */ }
  }
  protected open(index: number): void {
    if (this.dragged) return; // soltar depois de girar não abre o ponto
    const { type, ref_id, screen } = this.graph().nodes[index];
    void this.notes.follow({ type, id: ref_id, screen });
  }

  /* ---------- girar ---------- */
  private frame = 0;
  private start: { x: number; y: number; yaw: number; pitch: number } | null = null;
  private dragged = false;
  protected readonly turning = signal(false);

  protected press(event: PointerEvent): void {
    this.dragged = false;
    if (!event.button) this.start = { x: event.clientX, y: event.clientY, ...this.camera() };
  }
  protected drag(event: PointerEvent): void {
    if (!this.start) return;
    const dx = event.clientX - this.start.x, dy = event.clientY - this.start.y;
    if (!this.dragged) {
      if (Math.hypot(dx, dy) < DRAG_START_PX) return;
      this.dragged = true;
      this.turning.set(true);
      this.hovered.set(null);
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
      if (!this.solid()) this.moveTo(1);
    }
    const yaw = this.start.yaw + dx * TURN_SPEED, pitch = clamp(this.start.pitch - dy * TURN_SPEED, -MAX_TILT, MAX_TILT);
    this.camera.update(({ depth }) => ({ yaw, pitch, depth }));
  }
  protected release(): void { this.start = null; this.turning.set(false); }
  protected hover(index: number | null): void { if (!this.turning()) this.hovered.set(index); }
  protected flatten(event: Event): void { if (this.solid() && !(event.target as Element).closest('.gn')) this.moveTo(0); }

  /** 1 infla para o 3D; 0 achata e traz a câmera de volta para a frente. */
  protected moveTo(depth: 0 | 1): void {
    this.solid.set(depth === 1);
    cancelAnimationFrame(this.frame);
    const from = this.camera(), began = performance.now(), duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : MORPH_MS;
    const step = (now: number) => {
      const progress = duration ? clamp((now - began) / duration, 0, 1) : 1, eased = 1 - (1 - progress) ** 3;
      this.camera.update(({ yaw, pitch }) => ({
        yaw: depth ? yaw : from.yaw * (1 - eased), pitch: depth ? pitch : from.pitch * (1 - eased), depth: from.depth + (depth - from.depth) * eased,
      }));
      if (progress < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
}

function readHidden(): MapPart[] { try { return JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]'); } catch { return []; } }
