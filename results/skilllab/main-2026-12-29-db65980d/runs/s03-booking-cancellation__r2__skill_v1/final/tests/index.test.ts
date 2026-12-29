import { afterEach, describe, expect, it, vi } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const HOUR = 60 * 60 * 1000;
const START = Date.UTC(2027, 0, 15, 9, 0);

const booking = (overrides: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: START,
  venueUtcOffsetMinutes: 0,
  priceCents: 5000,
  status: 'confirmed',
  ...overrides,
});

describe('canCancelFree', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['more than 24 hours before', START - 48 * HOUR, true],
    ['1 ms more than 24 hours before', START - 24 * HOUR - 1, true],
    ['exactly 24 hours before', START - 24 * HOUR, true],
    ['1 ms less than 24 hours before', START - 24 * HOUR + 1, false],
    ['the previous evening', START - 13 * HOUR, false],
    ['at the start', START, false],
    ['after the start', START + HOUR, false],
  ])('%s', (_name, now, expected) => {
    expect(canCancelFree(booking(), now)).toBe(expected);
  });

  it.each([-720, -180, 0, 330, 840])('ignores venue offset %i', (venueUtcOffsetMinutes) => {
    const b = booking({ venueUtcOffsetMinutes });
    expect(canCancelFree(b, START - 24 * HOUR)).toBe(true);
    expect(canCancelFree(b, START - 24 * HOUR + 1)).toBe(false);
  });

  it('is false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), START - 48 * HOUR)).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('throws for non-finite time %s', (value) => {
    expect(() => canCancelFree(booking(), value)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: value }), START)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('throws for invalid offset %s', (venueUtcOffsetMinutes) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes }), START)).toThrow(RangeError);
  });

  it('does not read the system clock', () => {
    const spy = vi.spyOn(Date, 'now');
    canCancelFree(booking(), START - 48 * HOUR);
    expect(spy).not.toHaveBeenCalled();
  });
});
