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
  const { startsAtMs, venueUtcOffsetMinutes, status } = booking;

  if (!Number.isFinite(startsAtMs) || !Number.isFinite(nowMs)) {
    throw new RangeError('startsAtMs and nowMs must be finite numbers');
  }
  if (
    !Number.isInteger(venueUtcOffsetMinutes) ||
    venueUtcOffsetMinutes < -720 ||
    venueUtcOffsetMinutes > 840
  ) {
    throw new RangeError('venueUtcOffsetMinutes must be a whole number from -720 to 840');
  }

  // Elapsed time only: the venue's local date plays no part. Exactly 24 hours ahead is still free.
  // This also rules out appointments that have already started.
  return status !== 'cancelled' && startsAtMs - nowMs >= FREE_CANCELLATION_NOTICE_MS;
}
