import type { Subscription } from './types';

const MS_PER_DAY = 86_400_000;

/** The day number of an ISO date like "2031-03-10": days since 1970-01-01 (UTC). */
export function dayNumber(isoDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new RangeError(`not an ISO date: ${isoDate}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / MS_PER_DAY;
}

/** The number of days of the current period. */
export function periodDays(sub: Subscription): number {
  return sub.periodEnd - sub.periodStart;
}
