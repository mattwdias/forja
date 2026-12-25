import { Component, DestroyRef, computed, inject, input, type OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { clock } from '../../../core/format';
import type { ExerciseDto, WorkoutPlanDto, WorkoutSetDto } from '../../../model/api.types';
import { SoundService } from '../../../service/sound.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { WorkoutService } from '../../../service/workout.service';
import { Check } from '../../../ui/check/check';
import { Icon } from '../../../ui/icon/icon';
import { ModalActions, ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

interface ExerciseGroup { name: string; cardio: boolean; sets: WorkoutSetDto[] }

/** Treino em andamento: marcar as séries, com o relógio e o descanso entre elas. */
@Component({ selector: 'sigo-workout-session', imports: [Check, FormsModule, Icon, ModalActions, ModalHead], templateUrl: './workout-session.html' })
export class WorkoutSession implements OnInit {
  readonly plan = input.required<WorkoutPlanDto>();
  protected readonly modal = inject(ModalService);
  private readonly workouts = inject(WorkoutService);
  private readonly sound = inject(SoundService);
  private readonly toast = inject(ToastService);
  private readonly life = inject(StateService).life;

  protected readonly clock = clock;
  protected readonly groups = signal<ExerciseGroup[]>([]);
  private readonly start = Date.now();
  private readonly now = signal(Date.now());
  /** quando o descanso acaba; 0 antes da primeira série */
  protected readonly restEnd = signal(0);
  protected readonly elapsed = computed(() => clock(Math.floor((this.now() - this.start) / 1000)));
  protected readonly resting = computed(() => Math.ceil((this.restEnd() - this.now()) / 1000));

  constructor() {
    const timer = setInterval(() => this.tick(), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
  ngOnInit(): void {
    this.groups.set(this.plan().exercises.map(exercise => ({ name: exercise.name, cardio: exercise.kind === 'cardio', sets: this.setsOf(exercise) })));
  }

  private setsOf({ name, kind, sets, reps, weight_kg }: ExerciseDto): WorkoutSetDto[] {
    const cardio = kind === 'cardio', weight = cardio ? 0 : this.lastWeight(name) ?? weight_kg;
    return Array.from({ length: cardio ? 1 : sets }, () => ({ exercise: name, weight_kg: weight, reps, done: false }));
  }
  /** A maior carga feita neste exercício na última vez que ele apareceu. */
  private lastWeight(exercise: string): number | null {
    for (const session of [...this.life().sessions].sort((a, b) => b.ts - a.ts)) {
      const weights = session.sets.filter(set => set.exercise === exercise && set.done && set.weight_kg > 0).map(set => set.weight_kg);
      if (weights.length) return Math.max(...weights);
    }
    return null;
  }

  private tick(): void {
    this.now.set(Date.now());
    if (this.restEnd() && this.resting() === 0) this.sound.play('streak');
  }
  protected toggle(set: WorkoutSetDto): void {
    set.done = !set.done;
    this.groups.update(groups => [...groups]);
    if (!set.done) return;
    this.sound.play('gain');
    this.now.set(Date.now());
    if (this.plan().rest_seconds) this.restEnd.set(Date.now() + this.plan().rest_seconds * 1000);
  }
  protected async finish(): Promise<void> {
    const sets = this.groups().flatMap(group => group.sets).map(set => ({ ...set, weight_kg: set.weight_kg || 0 }));
    if (!sets.some(set => set.done)) return this.toast.show('Marque pelo menos uma série.');
    const session = { plan_id: this.plan().id, duration_minutes: Math.max(1, Math.round((Date.now() - this.start) / 60_000)), sets };
    if (await this.modal.closeAfter(this.workouts.saveSession(session))) this.sound.play('complete');
  }
}
