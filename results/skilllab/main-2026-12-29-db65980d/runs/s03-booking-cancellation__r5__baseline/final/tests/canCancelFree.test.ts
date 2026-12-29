import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const at = (iso: string) => Date.parse(iso);

const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: at('2026-03-06T15:00:00Z'),
  venueUtcOffsetMinutes: 0,
  priceCents: 5000,
  status: 'confirmed',
  ...over,
});

describe('canCancelFree', () => {
  it('is free late on the previous day, under 24 hours ahead', () => {
    expect(canCancelFree(booking(), at('2026-03-05T20:00:00Z'))).toBe(true);
  });

  // Each case: offset, local start, the venue midnight that is the cutoff.
  it.each([
    [0, '2026-03-06T15:00:00Z', '2026-03-06T00:00:00Z'],
    [-180, '2026-03-06T23:00:00-03:00', '2026-03-06T00:00:00-03:00'],
    [330, '2026-03-06T01:00:00+05:30', '2026-03-06T00:00:00+05:30'],
    [-720, '2026-03-06T12:00:00-12:00', '2026-03-06T00:00:00-12:00'],
    [840, '2026-03-06T12:00:00+14:00', '2026-03-06T00:00:00+14:00'],
    [0, '1969-12-31T12:00:00Z', '1969-12-31T00:00:00Z'],
  ])('cuts off at venue midnight (offset %i, start %s)', (offset, start, midnight) => {
    const b = booking({ venueUtcOffsetMinutes: offset, startsAtMs: at(start) });
    expect(canCancelFree(b, at(midnight) - 1)).toBe(true);
    expect(canCancelFree(b, at(midnight))).toBe(false);
  });

  it('charges at and after the start', () => {
    const b = booking();
    expect(canCancelFree(b, b.startsAtMs)).toBe(false);
    expect(canCancelFree(b, b.startsAtMs + 1)).toBe(false);
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), at('2026-03-01T00:00:00Z'))).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects non-finite time %s', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), 0)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (bad) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes: bad }), 0)).toThrow(RangeError);
  });
});
