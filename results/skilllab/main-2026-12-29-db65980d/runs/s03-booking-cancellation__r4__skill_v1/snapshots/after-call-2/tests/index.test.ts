import { describe, expect, it, vi } from 'vitest';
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
  it.each([
    [start - 48 * HOUR, true],
    [start - 24 * HOUR - 1, true],
    [start - 24 * HOUR, true],
    [start - 24 * HOUR + 1, false],
    [start - 19 * HOUR, false], // the day before, but under 24 hours
    [start - 1, false],
    [start, false],
    [start + 1, false],
  ])('at %i returns %s', (now, expected) => {
    expect(canCancelFree(booking(), now)).toBe(expected);
  });

  it.each([-720, -180, 0, 330, 840])('ignores venue offset %i', (venueUtcOffsetMinutes) => {
    const b = booking({ venueUtcOffsetMinutes });
    expect(canCancelFree(b, start - 24 * HOUR)).toBe(true);
    expect(canCancelFree(b, start - 24 * HOUR + 1)).toBe(false);
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), start - 48 * HOUR)).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects non-finite time %s', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), start)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (venueUtcOffsetMinutes) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes }), start - 48 * HOUR)).toThrow(RangeError);
  });

  it('does not read the system clock', () => {
    const spy = vi.spyOn(Date, 'now');
    canCancelFree(booking(), start - 48 * HOUR);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
