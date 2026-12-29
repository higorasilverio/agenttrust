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
 * Free until midnight at the venue at the start of the appointment's calendar day.
 */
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

  if (status === 'cancelled') return false;

  const offsetMs = venueUtcOffsetMinutes * MS_PER_MINUTE;
  const venueDay = (ms: number) => Math.floor((ms + offsetMs) / MS_PER_DAY);

  // An earlier venue day also means the appointment has not started yet.
  return venueDay(nowMs) < venueDay(startsAtMs);
}
