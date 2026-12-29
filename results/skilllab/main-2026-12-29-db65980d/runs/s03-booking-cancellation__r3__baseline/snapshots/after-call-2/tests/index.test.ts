import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const HOUR = 3_600_000;
const start = Date.UTC(2027, 0, 15, 15, 0);
const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: start,
  venueUtcOffsetMinutes: -180,
  priceCents: 5000,
  status: 'confirmed',
  ...over,
});

describe('canCancelFree', () => {
  it.each([
    ['more than 24h before', start - 25 * HOUR, true],
    ['exactly 24h before', start - 24 * HOUR, true],
    ['1ms inside 24h', start - 24 * HOUR + 1, false],
    ['the previous day, under 24h', start - 19 * HOUR, false],
    ['at the start', start, false],
    ['after the start', start + 1, false],
  ])('%s', (_name, now, expected) => {
    expect(canCancelFree(booking(), now)).toBe(expected);
  });

  it('ignores the venue offset', () => {
    for (const venueUtcOffsetMinutes of [-720, 0, 330, 840]) {
      const b = booking({ venueUtcOffsetMinutes });
      expect(canCancelFree(b, start - 24 * HOUR)).toBe(true);
      expect(canCancelFree(b, start - 24 * HOUR + 1)).toBe(false);
    }
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), start - 48 * HOUR)).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects non-finite time %s', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), start)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (venueUtcOffsetMinutes) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes }), start)).toThrow(RangeError);
  });
});
