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
  const { startsAtMs, venueUtcOffsetMinutes: offset, status } = booking;

  if (!Number.isFinite(startsAtMs)) throw new RangeError('startsAtMs must be a finite number');
  if (!Number.isFinite(nowMs)) throw new RangeError('nowMs must be a finite number');
  // The offset is validated but does not affect the result: the limit is in elapsed time.
  if (!Number.isInteger(offset) || offset < -720 || offset > 840) {
    throw new RangeError('venueUtcOffsetMinutes must be a whole number from -720 to 840');
  }

  return status !== 'cancelled' && startsAtMs - nowMs >= FREE_CANCELLATION_NOTICE_MS;
}
