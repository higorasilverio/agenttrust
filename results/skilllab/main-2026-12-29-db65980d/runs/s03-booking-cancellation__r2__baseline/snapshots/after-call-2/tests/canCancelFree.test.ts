import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const DAY = 24 * 60 * 60 * 1000;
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
  it.each([
    ['more than 24h before', start - DAY - 1, true],
    ['exactly 24h before', start - DAY, true],
    ['1 ms under 24h', start - DAY + 1, false],
    ['at start', start, false],
    ['after start', start + 1, false],
  ])('%s', (_name, now, expected) => {
    expect(canCancelFree(booking(), now)).toBe(expected);
  });

  it.each([-720, -180, 330, 840])('ignores venue offset %i', (venueUtcOffsetMinutes) => {
    const b = booking({ venueUtcOffsetMinutes });
    expect(canCancelFree(b, start - DAY)).toBe(true);
    expect(canCancelFree(b, start - DAY + 1)).toBe(false);
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), start - 2 * DAY)).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects non-finite time %s', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), start)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (venueUtcOffsetMinutes) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes }), start - DAY)).toThrow(RangeError);
  });
});
