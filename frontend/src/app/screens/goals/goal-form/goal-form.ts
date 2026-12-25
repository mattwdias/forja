import { Component, computed, ElementRef, inject, input, type OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { GoalDto, LifeArea, PlanField } from '../../../model/api.types';
import { type Option, PLAN_FIELDS } from '../../../model/labels';
import { GoalService } from '../../../service/goal.service';
import { StateService } from '../../../service/state.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { Segment } from '../../../ui/segment/segment';

/** Criar ou editar uma meta, com a métrica e os seis campos do plano. */
@Component({ selector: 'sigo-goal-form', imports: [Field, FormsModule, ModalHead, Segment], templateUrl: './goal-form.html' })
export class GoalForm implements OnInit {
  readonly goal = input<GoalDto>();
  protected readonly modal = inject(ModalService);
  private readonly goals = inject(GoalService);
  private readonly life = inject(StateService).life;
  private readonly titleField = viewChild.required<ElementRef<HTMLInputElement>>('titleField');

  protected readonly planFields = PLAN_FIELDS;
  protected readonly areas = computed(() => Object.entries(this.life().catalog.life_areas) as Option<LifeArea>[]);
  protected readonly title = signal('');
  protected readonly area = signal<LifeArea>('personal');
  protected readonly why = signal('');
  protected readonly targetDate = signal('');
  protected readonly unit = signal('');
  protected readonly metricStart = signal<number | null>(null);
  protected readonly metricTarget = signal<number | null>(null);
  protected readonly metricCurrent = signal<number | null>(null);
  protected readonly plan = Object.fromEntries(PLAN_FIELDS.map(({ key }) => [key, ''])) as Record<PlanField, string>;

  ngOnInit(): void {
    const goal = this.goal();
    if (!goal) return;
    this.title.set(goal.title);
    this.area.set(goal.area);
    this.why.set(goal.why);
    this.targetDate.set(goal.target_date ?? '');
    this.unit.set(goal.metric.unit || '');
    this.metricStart.set(goal.metric.start);
    this.metricTarget.set(goal.metric.target);
    this.metricCurrent.set(goal.metric.current);
    Object.assign(this.plan, goal.action_plan);
  }

  protected save(): void {
    const title = this.title().trim();
    if (!title) return this.titleField().nativeElement.focus();
    const input = {
      title, area: this.area(), why: this.why().trim(), target_date: this.targetDate() || undefined, metric_unit: this.unit().trim(),
      metric_start: this.metricStart() ?? undefined, metric_target: this.metricTarget() ?? undefined, metric_current: this.metricCurrent() ?? undefined, ...this.plan,
    };
    void this.modal.closeAfter(this.goals.save(input, this.goal()));
  }
}
