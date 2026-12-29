import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const at = (iso: string) => Date.parse(iso);

const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: at('2027-01-15T15:00:00Z'),
  venueUtcOffsetMinutes: 0,
  priceCents: 5000,
  status: 'confirmed',
  ...over,
});

describe('canCancelFree', () => {
  it.each([
    [-720, '-12:00'],
    [-180, '-03:00'],
    [0, '+00:00'],
    [330, '+05:30'],
    [840, '+14:00'],
  ])('cuts off at venue midnight (offset %i)', (offset, zone) => {
    const b = booking({
      startsAtMs: at(`2027-01-15T15:00:00${zone}`),
      venueUtcOffsetMinutes: offset,
    });
    const midnight = at(`2027-01-15T00:00:00${zone}`);
    expect(canCancelFree(b, midnight - 1)).toBe(true);
    expect(canCancelFree(b, midnight)).toBe(false);
  });

  it('is free late the previous evening, under 24 hours before', () => {
    expect(canCancelFree(booking(), at('2027-01-14T20:00:00Z'))).toBe(true);
  });

  it('charges on the appointment day, at the start and after it', () => {
    const b = booking();
    for (const now of [b.startsAtMs - 1, b.startsAtMs, b.startsAtMs + 1, b.startsAtMs + 86_400_000]) {
      expect(canCancelFree(b, now)).toBe(false);
    }
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), at('2027-01-01T00:00:00Z'))).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects non-finite time %s', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), 0)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (bad) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes: bad }), 0)).toThrow(RangeError);
  });
});
