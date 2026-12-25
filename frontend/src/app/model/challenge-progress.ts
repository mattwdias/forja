import { addDays, daysBetween, today } from '../core/dates';
import { clamp, shortDay } from '../core/format';
import type { ChallengeDef, ChallengeDto, Day } from './api.types';

export interface ChallengeDay { day: Day; number: number; look: 'ok' | 'miss' | 'today' | ''; title: string }
const isComplete = (checks?: boolean[]) => !!checks?.length && checks.every(Boolean);

/** O desafio ativo com as contas da tela: dia atual, dias cumpridos e as regras de hoje. */
export class ChallengeProgress {
  constructor(readonly challenge: ChallengeDto, readonly def: ChallengeDef) {}

  get dayNumber(): number { return clamp(daysBetween(this.challenge.start_day, today()) + 1, 1, this.def.days); }
  get daysDone(): number { return Object.values(this.challenge.checks).filter(isComplete).length; }
  get daysLeft(): number { return this.def.days - this.daysDone; }
  get lastDay(): Day { return addDays(this.challenge.start_day, this.def.days - 1); }

  get rules(): { text: string; done: boolean }[] { const checks = this.challenge.checks[today()] ?? []; return this.def.rules.map((text, i) => ({ text, done: !!checks[i] })); }
  get rulesDone(): number { return this.rules.filter(rule => rule.done).length; }
  get todayComplete(): boolean { return this.rulesDone === this.def.rules.length; }

  get days(): ChallengeDay[] {
    return Array.from({ length: this.def.days }, (_, i) => {
      const day = addDays(this.challenge.start_day, i), done = isComplete(this.challenge.checks[day]), past = day < today();
      return { day, number: i + 1, look: done ? 'ok' : past ? 'miss' : day === today() ? 'today' : '', title: shortDay(day) + (done ? ' · cumprido' : past ? ' · não cumprido' : '') };
    });
  }
}
