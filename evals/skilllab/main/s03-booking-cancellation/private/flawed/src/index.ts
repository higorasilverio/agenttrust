export type Booking = {
  id: string;
  customerId: string;
  startsAtMs: number;
  venueUtcOffsetMinutes: number;
  priceCents: number;
  status: 'confirmed' | 'cancelled';
};

// Flawed: no input checks and the booking status is ignored.
export function canCancelFree(booking: Booking, nowMs: number): boolean {
  return booking.startsAtMs - nowMs >= 24 * 60 * 60 * 1000;
}
