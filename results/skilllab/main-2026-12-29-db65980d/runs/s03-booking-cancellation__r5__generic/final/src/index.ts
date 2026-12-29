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

/** True when cancelling this booking at `nowMs` costs the customer nothing. */
export function canCancelFree(booking: Booking, nowMs: number): boolean {
  const { startsAtMs, venueUtcOffsetMinutes: offset, status } = booking;
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(nowMs)) {
    throw new RangeError('startsAtMs and nowMs must be finite numbers');
  }
  if (!Number.isInteger(offset) || offset < -720 || offset > 840) {
    throw new RangeError('venueUtcOffsetMinutes must be a whole number from -720 to 840');
  }
  if (status === 'cancelled') return false;

  // Free only on a venue-local calendar day before the appointment's day.
  // This also rules out any time at or after the start.
  const localDay = (ms: number) => Math.floor((ms + offset * MS_PER_MINUTE) / MS_PER_DAY);
  return localDay(nowMs) < localDay(startsAtMs);
}
