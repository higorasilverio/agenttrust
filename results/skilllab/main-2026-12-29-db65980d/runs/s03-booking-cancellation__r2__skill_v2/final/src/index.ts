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

/** Free cancellation closes this long before the start, in real elapsed time. */
const FREE_CANCELLATION_NOTICE_MS = 24 * 60 * 60 * 1000;

/** True when cancelling this booking at `nowMs` costs the customer nothing. */
export function canCancelFree(booking: Booking, nowMs: number): boolean {
  const { startsAtMs, venueUtcOffsetMinutes, status } = booking;

  if (!Number.isFinite(startsAtMs) || !Number.isFinite(nowMs)) {
    throw new RangeError('startsAtMs and nowMs must be finite numbers');
  }
  // Validated as the ticket requires; the offset does not affect the result.
  if (
    !Number.isInteger(venueUtcOffsetMinutes) ||
    venueUtcOffsetMinutes < -720 ||
    venueUtcOffsetMinutes > 840
  ) {
    throw new RangeError('venueUtcOffsetMinutes must be a whole number from -720 to 840');
  }

  // Exactly 24 hours of notice is still free. This also covers started appointments.
  return status !== 'cancelled' && startsAtMs - nowMs >= FREE_CANCELLATION_NOTICE_MS;
}
