export type Booking = {
  id: string;
  customerId: string;
  startsAtMs: number;
  venueUtcOffsetMinutes: number;
  priceCents: number;
  status: 'confirmed' | 'cancelled';
};

function check(booking: Booking, nowMs: number): void {
  if (!Number.isFinite(booking.startsAtMs)) throw new RangeError('startsAtMs must be a finite number');
  if (!Number.isFinite(nowMs)) throw new RangeError('nowMs must be a finite number');
  const offset = booking.venueUtcOffsetMinutes;
  if (!Number.isInteger(offset) || offset < -720 || offset > 840) throw new RangeError('venueUtcOffsetMinutes must be a whole number from -720 to 840');
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Number of the calendar day at the venue. */
const localDay = (ms: number, offsetMinutes: number): number => Math.floor((ms + offsetMinutes * 60_000) / DAY_MS);

export function canCancelFree(booking: Booking, nowMs: number): boolean {
  check(booking, nowMs);
  if (booking.status === 'cancelled' || nowMs >= booking.startsAtMs) return false;
  // Free on every venue calendar day before the day of the appointment.
  return localDay(nowMs, booking.venueUtcOffsetMinutes) < localDay(booking.startsAtMs, booking.venueUtcOffsetMinutes);
}
