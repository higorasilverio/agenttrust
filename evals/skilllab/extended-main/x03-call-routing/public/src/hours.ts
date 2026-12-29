import type { DayHours, LocalTime } from './types';

export const MINUTES_PER_DAY = 1440;

/** "09:30" -> 570. Used by the admin screen. */
export function parseClock(text: string): number {
  const found = /^(\d{2}):(\d{2})$/.exec(text);
  if (!found) throw new RangeError(`bad clock text: ${text}`);
  const minutes = Number(found[1]) * 60 + Number(found[2]);
  if (Number(found[2]) > 59 || minutes >= MINUTES_PER_DAY) throw new RangeError(`bad clock text: ${text}`);
  return minutes;
}

/**
 * Is the site open at this local time?
 * Open from openMinute up to, but not including, closeMinute.
 * Throws a RangeError for a bad time.
 */
export function isOpen(hours: (DayHours | null)[], at: LocalTime): boolean {
  if (!Number.isInteger(at.day) || at.day < 0 || at.day > 6) throw new RangeError(`bad day: ${at.day}`);
  if (!Number.isInteger(at.minute) || at.minute < 0 || at.minute >= MINUTES_PER_DAY) throw new RangeError(`bad minute: ${at.minute}`);
  const day = hours[at.day];
  if (!day) return false;
  return at.minute >= day.openMinute && at.minute < day.closeMinute;
}
