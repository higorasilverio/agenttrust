import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const DAY = 24 * 60 * 60 * 1000;
const start = Date.UTC(2027, 0, 8, 15, 0);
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
  it('is free at or more than 24 hours before the start', () => {
    expect(canCancelFree(booking(), start - DAY - 1)).toBe(true);
    expect(canCancelFree(booking(), start - DAY)).toBe(true);
  });

  it('charges any later than 24 hours before, including at and after the start', () => {
    for (const now of [start - DAY + 1, start - 1, start, start + 1]) {
      expect(canCancelFree(booking(), now)).toBe(false);
    }
  });

  it('ignores the venue offset and local date', () => {
    for (const venueUtcOffsetMinutes of [-720, -180, 0, 330, 840]) {
      const b = booking({ venueUtcOffsetMinutes });
      expect(canCancelFree(b, start - DAY)).toBe(true);
      expect(canCancelFree(b, start - DAY + 1)).toBe(false);
    }
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), start - 2 * DAY)).toBe(false);
  });

  it('throws RangeError for invalid input', () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
      expect(() => canCancelFree(booking({ startsAtMs: bad }), start)).toThrow(RangeError);
    }
    for (const venueUtcOffsetMinutes of [-721, 841, 1.5, NaN, Infinity]) {
      expect(() => canCancelFree(booking({ venueUtcOffsetMinutes }), start)).toThrow(RangeError);
    }
  });
});
