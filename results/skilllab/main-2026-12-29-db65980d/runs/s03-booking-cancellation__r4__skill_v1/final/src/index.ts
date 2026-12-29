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

const FREE_CANCELLATION_NOTICE_MS = 24 * 60 * 60 * 1000;

/** True when cancelling this booking at `nowMs` costs the customer nothing. */
export function canCancelFree(booking: Booking, nowMs: number): boolean {
  if (!Number.isFinite(booking.startsAtMs) || !Number.isFinite(nowMs)) {
    throw new RangeError('startsAtMs and nowMs must be finite numbers');
  }
  const offset = booking.venueUtcOffsetMinutes;
  if (!Number.isInteger(offset) || offset < -720 || offset > 840) {
    throw new RangeError('venueUtcOffsetMinutes must be a whole number from -720 to 840');
  }
  if (booking.status === 'cancelled') return false;
  // 24 elapsed hours, inclusive. This also excludes appointments that have started.
  return booking.startsAtMs - nowMs >= FREE_CANCELLATION_NOTICE_MS;
}
