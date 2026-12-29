import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: Date.parse('2027-03-12T15:00:00Z'),
  venueUtcOffsetMinutes: 0,
  priceCents: 5000,
  status: 'confirmed',
  ...over,
});

describe('canCancelFree', () => {
  it.each([-720, -180, 0, 330, 840])('cuts off at venue midnight (offset %i)', (offset) => {
    const local = (iso: string) => Date.parse(`${iso}Z`) - offset * 60_000;
    const b = booking({ startsAtMs: local('2027-03-12T15:00:00'), venueUtcOffsetMinutes: offset });
    const midnight = local('2027-03-12T00:00:00');
    expect(canCancelFree(b, midnight - 1)).toBe(true);
    expect(canCancelFree(b, midnight)).toBe(false);
  });

  it('is free late the previous evening, under 24 hours ahead', () => {
    expect(canCancelFree(booking(), Date.parse('2027-03-11T23:00:00Z'))).toBe(true);
  });

  it('charges on the appointment day, at the start and after', () => {
    const b = booking();
    for (const now of [b.startsAtMs - 1, b.startsAtMs, b.startsAtMs + 3 * 86_400_000]) {
      expect(canCancelFree(b, now)).toBe(false);
    }
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), 0)).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects time %s', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), 0)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (offset) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes: offset }), 0)).toThrow(RangeError);
  });
});
