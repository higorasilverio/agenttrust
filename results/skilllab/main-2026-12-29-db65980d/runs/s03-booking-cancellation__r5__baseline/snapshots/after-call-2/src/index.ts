export type Booking = {
  id: string;
  customerId: string;
  /** Start of the appointment, epoch milliseconds. */
  startsAtMs: number;
  /** Offset of the venue from UTC in minutes, for example -180 or 330. It never changes for a booking. */
  venueUtcOffsetMinutes: number;
  priceCents: number;
  status: 'confirmed' | 'cancelled';
};

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

/**
 * True when cancelling this booking at `nowMs` costs the customer nothing.
 *
 * Free before the midnight (venue local time) that begins the appointment's calendar day.
 */
export function canCancelFree(booking: Booking, nowMs: number): boolean {
  const { startsAtMs, venueUtcOffsetMinutes: offset, status } = booking;
  if (!Number.isFinite(startsAtMs)) {
    throw new RangeError('startsAtMs must be a finite number');
  }
  if (!Number.isFinite(nowMs)) {
    throw new RangeError('nowMs must be a finite number');
  }
  if (!Number.isInteger(offset) || offset < -720 || offset > 840) {
    throw new RangeError('venueUtcOffsetMinutes must be a whole number from -720 to 840');
  }
  if (status === 'cancelled') return false;

  const offsetMs = offset * MS_PER_MINUTE;
  const localDayStartMs = Math.floor((startsAtMs + offsetMs) / MS_PER_DAY) * MS_PER_DAY;
  // The cutoff is never after the start, so a started appointment is also covered.
  return nowMs < localDayStartMs - offsetMs;
}
