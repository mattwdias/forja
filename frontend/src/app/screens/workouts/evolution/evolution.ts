import { Component, computed, inject, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { weekStart } from '../../../core/dates';
import { shortDay } from '../../../core/format';
import { StateService } from '../../../service/state.service';
import { BarChart } from '../../../ui/charts/bar-chart';
import { LineChart } from '../../../ui/charts/line-chart';
import { Empty } from '../../../ui/empty/empty';

const WEEKS = 8;

/** Carga máxima de um exercício, treino a treino, e o volume das últimas semanas. */
@Component({
  selector: 'sigo-evolution',
  imports: [BarChart, Empty, FormsModule, LineChart],
  template: `
    @if (exercise()) {
      <div class="grid g2">
        <div class="card hl">
          <div class="ctitle"><span>Carga máxima</span><select class="input wk-select" [(ngModel)]="exercise">@for (name of exercises(); track name) { <option [ngValue]="name">{{ name }}</option> }</select></div>
          @if (loads().length > 1) { <sigo-line-chart [points]="loads()" unit="kg" /> } @else { <div class="muted small">Precisa de pelo menos 2 treinos com esse exercício.</div> }
          @if (loads().length) { <div class="small muted mt8">De {{ loads()[0].value }} kg para {{ loads().at(-1)?.value }} kg em {{ loads().length }} treinos</div> }
        </div>
        <div class="card hl"><div class="ctitle">Volume por semana (kg)</div><sigo-bar-chart [points]="volumes()" /></div>
      </div>
    } @else { <div class="card"><sigo-empty icon="trend" heading="Sem dados ainda" text="Registre treinos com carga para ver sua evolução." /></div> }`,
})
export class Evolution {
  private readonly life = inject(StateService).life;
  private readonly sessions = computed(() => [...this.life().sessions].sort((a, b) => a.ts - b.ts));
  protected readonly exercises = computed(() => [...new Set(this.sessions().flatMap(session => session.sets.filter(set => set.weight_kg > 0).map(set => set.exercise)))]);
  protected readonly exercise = linkedSignal<string[], string | undefined>({
    source: this.exercises, computation: (names, previous) => (previous?.value && names.includes(previous.value) ? previous.value : names[0]),
  });
  protected readonly loads = computed(() => this.sessions()
    .map(({ day, sets }) => ({ label: shortDay(day), value: Math.max(0, ...sets.filter(set => set.exercise === this.exercise() && set.done).map(set => set.weight_kg)) }))
    .filter(point => point.value > 0));
  protected readonly volumes = computed(() => {
    const weeks = new Map<string, number>();
    for (const { day, volume_kg } of this.sessions()) weeks.set(weekStart(day), (weeks.get(weekStart(day)) ?? 0) + volume_kg);
    return [...weeks].slice(-WEEKS).map(([week, volume]) => ({ label: shortDay(week), value: Math.round(volume) }));
  });
}
