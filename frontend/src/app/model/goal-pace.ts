import { clamp } from '../core/format';
import { dayOfTimestamp, daysBetween, today } from '../core/dates';
import type { GoalDto } from './api.types';

const SLACK_PERCENT = 5;
/** Onde a meta deveria estar hoje, pelo tempo entre a criação e o prazo. null: sem prazo, ou já terminada. */
export function goalPace(goal: GoalDto): { expected: number; onTrack: boolean } | null {
  if (goal.status !== 'active' || !goal.target_date) return null;
  const start = dayOfTimestamp(Date.parse(goal.created_at)), total = daysBetween(start, goal.target_date);
  if (total <= 0) return null;
  const expected = clamp(daysBetween(start, today()) / total * 100, 0, 100);
  return { expected, onTrack: goal.progress_percent >= expected - SLACK_PERCENT };
}
