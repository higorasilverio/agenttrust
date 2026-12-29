import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const at = (iso: string) => Date.parse(iso);

const booking = (overrides: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: at('2026-03-10T15:00:00Z'),
  venueUtcOffsetMinutes: 0,
  priceCents: 5000,
  status: 'confirmed',
  ...overrides,
});

describe('canCancelFree', () => {
  it('is free late on the previous day, with less than 24 hours left', () => {
    expect(canCancelFree(booking(), at('2026-03-09T23:59:59.999Z'))).toBe(true);
  });

  it('charges the fee from midnight of the appointment day', () => {
    expect(canCancelFree(booking(), at('2026-03-10T00:00:00Z'))).toBe(false);
  });

  it.each([-720, -180, 330, 840])('uses venue midnight for offset %i', (offset) => {
    const midnight = at('2026-03-10T00:00:00Z') - offset * 60_000;
    const b = booking({
      venueUtcOffsetMinutes: offset,
      startsAtMs: midnight + 15 * 3_600_000,
    });
    expect(canCancelFree(b, midnight - 1)).toBe(true);
    expect(canCancelFree(b, midnight)).toBe(false);
  });

  it('charges the fee at and after the start', () => {
    const b = booking();
    expect(canCancelFree(b, b.startsAtMs)).toBe(false);
    expect(canCancelFree(b, b.startsAtMs + 86_400_000)).toBe(false);
  });

  it('returns false for a cancelled booking', () => {
    expect(canCancelFree(booking({ status: 'cancelled' }), at('2026-03-01T00:00:00Z'))).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects the time %s', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), 0)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects the offset %s', (offset) => {
    expect(() => canCancelFree(booking({ venueUtcOffsetMinutes: offset }), 0)).toThrow(RangeError);
  });
});
