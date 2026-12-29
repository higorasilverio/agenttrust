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

export function canCancelFree(booking: Booking, nowMs: number): boolean {
  check(booking, nowMs);
  if (booking.status === 'cancelled' || nowMs >= booking.startsAtMs) return false;
  // Real elapsed time: at least 24 full hours must be left before the start.
  return booking.startsAtMs - nowMs >= DAY_MS;
}
