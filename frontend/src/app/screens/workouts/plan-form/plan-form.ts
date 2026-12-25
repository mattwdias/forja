import { Component, inject, input, type OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { clock } from '../../../core/format';
import type { ExerciseDto, ExerciseKind, WorkoutPlanDto } from '../../../model/api.types';
import type { Option } from '../../../model/labels';
import { ToastService } from '../../../service/toast.service';
import { WorkoutService } from '../../../service/workout.service';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalActions, ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { Segment } from '../../../ui/segment/segment';

const newExercise = (): ExerciseDto => ({ name: '', kind: 'weight', sets: 3, reps: 10, weight_kg: 0, rir: 2 });

/** Montar ou editar uma ficha de treino. */
@Component({ selector: 'sigo-plan-form', imports: [Field, FormsModule, Icon, ModalActions, ModalHead, Segment], templateUrl: './plan-form.html' })
export class PlanForm implements OnInit {
  readonly plan = input<WorkoutPlanDto>();
  protected readonly modal = inject(ModalService);
  private readonly workouts = inject(WorkoutService);
  private readonly toast = inject(ToastService);

  protected readonly kinds: Option<ExerciseKind>[] = [['weight', 'Peso'], ['cardio', 'Cardio']];
  protected readonly rests = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300].map((seconds): Option<number> => [seconds, seconds ? clock(seconds) : 'Sem descanso']);
  protected readonly name = signal('');
  protected readonly goal = signal('');
  protected readonly minutes = signal<number | null>(null);
  protected readonly rest = signal(120);
  protected readonly exercises = signal([newExercise()]);

  ngOnInit(): void {
    const plan = this.plan();
    if (!plan) return;
    this.name.set(plan.name);
    this.goal.set(plan.goal || '');
    this.minutes.set(plan.duration_minutes);
    this.rest.set(plan.rest_seconds);
    this.exercises.set(plan.exercises.map(exercise => ({ ...exercise })));
  }

  protected addExercise(): void { this.exercises.update(list => [...list, newExercise()]); }
  protected removeExercise(exercise: ExerciseDto): void { this.exercises.update(list => list.filter(one => one !== exercise)); }

  protected save(): void {
    const name = this.name().trim(), exercises = this.exercises().filter(exercise => exercise.name.trim());
    if (!name || !exercises.length) return this.toast.show('Dê um nome e adicione pelo menos um exercício.');
    const plan = { name, goal: this.goal().trim(), duration_minutes: this.minutes() || undefined, rest_seconds: this.rest(), exercises };
    void this.modal.closeAfter(this.workouts.savePlan(plan, this.plan()));
  }
}
