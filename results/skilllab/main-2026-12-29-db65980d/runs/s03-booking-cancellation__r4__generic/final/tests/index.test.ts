import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const HOUR = 3_600_000;
const start = Date.UTC(2027, 0, 15, 15, 0);
const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: start,
  venueUtcOffsetMinutes: 0,
  priceCents: 5000,
  status: 'confirmed',
  ...over,
});

describe('canCancelFree', () => {
  it('is free at 24 hours or more before the start', () => {
    expect(canCancelFree(booking(), start - 48 * HOUR)).toBe(true);
    expect(canCancelFree(booking(), start - 24 * HOUR)).toBe(true);
  });

  it('charges any later than 24 hours before', () => {
    expect(canCancelFree(booking(), start - 24 * HOUR + 1)).toBe(false);
    // previous calendar day, but only 19 hours ahead
    expect(canCancelFree(booking(), start - 19 * HOUR)).toBe(false);
  });

  it('is false once started', () => {
    expect(canCancelFree(booking(), start)).toBe(false);
    expect(canCancelFree(booking(), start + HOUR)).toBe(false);
  });

  it('is false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), start - 48 * HOUR)).toBe(false);
  });

  it('ignores the venue offset', () => {
    for (const venueUtcOffsetMinutes of [-720, -180, 330, 840]) {
      const b = booking({ venueUtcOffsetMinutes });
      expect(canCancelFree(b, start - 24 * HOUR)).toBe(true);
      expect(canCancelFree(b, start - 24 * HOUR + 1)).toBe(false);
    }
  });

  it.each([NaN, Infinity, -Infinity])('rejects non-finite time %s', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), start)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (venueUtcOffsetMinutes) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes }), start)).toThrow(RangeError);
  });
});
