// O que todas as partes dos dados de exemplo usam: a pessoa, as datas e um sorteio que sai sempre igual.
import type { Day } from '../../../shared/api.types.ts';
import { insert } from '../db/db.ts';
import type { XpRow } from '../db/tables.ts';
import { today as todayOf, type User } from '../game/user.ts';
import { addDays, pad } from '../lib/dates.ts';
import { uid } from '../lib/util.ts';
import { toEpoch } from '../lib/when.ts';

export const DAYS = 34;

export class Demo {
  readonly user: User;
  readonly today: Day;
  readonly start: Day;
  readonly random = sameEveryTime(42);

  constructor(user: User) {
    this.user = user;
    this.today = todayOf(user);
    this.start = this.daysFromNow(-DAYS);
  }
  daysFromNow(count: number): Day {
    return addDays(this.today, count);
  }
  /** O instante de um horário local. */
  at(day: Day, hour: number, minute = 0): number {
    return toEpoch(this.user.settings.timezone, day, `${pad(hour)}:${pad(minute)}`);
  }
  chance(probability: number): boolean {
    return this.random() < probability;
  }
  /** Inteiro de `from` até `from + count - 1`. */
  between(from: number, count: number): number {
    return from + Math.floor(this.random() * count);
  }
  pick<T>(options: readonly T[]): T {
    return options[this.between(0, options.length)]!;
  }
  xp(day: Day, ts: number, amount: number, reason: string, pillar: XpRow['pillar'], ref: string | null = null): void {
    insert('xp_events', { id: uid(), user_id: this.user.id, ts, day, amount, reason, pillar, ref });
  }
}

/** mulberry32: a mesma semente dá sempre a mesma sequência. */
function sameEveryTime(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
