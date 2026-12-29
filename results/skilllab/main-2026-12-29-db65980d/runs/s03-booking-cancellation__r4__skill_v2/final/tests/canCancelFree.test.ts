import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const HOUR = 60 * 60 * 1000;
const start = Date.UTC(2026, 0, 10, 18, 0);
const booking = (overrides: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: start,
  venueUtcOffsetMinutes: 0,
  priceCents: 5000,
  status: 'confirmed',
  ...overrides,
});

describe('canCancelFree', () => {
  it.each([
    ['more than 24h before', start - 48 * HOUR, true],
    ['exactly 24h before', start - 24 * HOUR, true],
    ['1ms inside 24h', start - 24 * HOUR + 1, false],
    ['previous day but under 24h', start - 22 * HOUR, false],
    ['at the start', start, false],
    ['after the start', start + HOUR, false],
  ])('%s', (_name, now, expected) => {
    expect(canCancelFree(booking(), now)).toBe(expected);
  });

  it.each([-720, -180, 0, 330, 840])('ignores venue offset %s', (venueUtcOffsetMinutes) => {
    const b = booking({ venueUtcOffsetMinutes });
    expect(canCancelFree(b, start - 24 * HOUR)).toBe(true);
    expect(canCancelFree(b, start - 24 * HOUR + 1)).toBe(false);
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), start - 48 * HOUR)).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects non-finite time %s', (value) => {
    expect(() => canCancelFree(booking(), value)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: value }), start)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (venueUtcOffsetMinutes) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes }), start)).toThrow(RangeError);
  });
});
