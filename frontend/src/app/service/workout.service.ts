import { Injectable, inject } from '@angular/core';
import { StateService } from './state.service';
import type { ExerciseDto, WorkoutPlanDto, WorkoutSetDto } from '../model/api.types';

export interface PlanInput { name: string; goal: string; duration_minutes?: number; rest_seconds: number; exercises: ExerciseDto[] }
export interface SessionInput { plan_id: string; duration_minutes: number; sets: WorkoutSetDto[] }

@Injectable({ providedIn: 'root' })
export class WorkoutService {
  private readonly store = inject(StateService);
  savePlan(input: PlanInput, plan?: WorkoutPlanDto) {
    return plan ? this.store.write('PATCH', `/api/workouts/plans/${plan.id}`, input) : this.store.write('POST', '/api/workouts/plans', input);
  }
  removePlan(plan: WorkoutPlanDto) { return this.store.write('DELETE', `/api/workouts/plans/${plan.id}`); }
  saveSession(input: SessionInput) { return this.store.write('POST', '/api/workouts/sessions', input, 'Treino salvo'); }
}
