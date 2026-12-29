import { describe, expect, it } from 'vitest';
import { canCancelFree, type Booking } from '../src/index';

const at = (iso: string) => Date.parse(iso);

const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'b1',
  customerId: 'c1',
  startsAtMs: at('2026-03-10T15:00:00Z'),
  venueUtcOffsetMinutes: 0,
  priceCents: 5000,
  status: 'confirmed',
  ...over,
});

describe('canCancelFree', () => {
  it.each([-720, -180, 0, 330, 840])('cuts off at venue midnight (offset %i)', (offset) => {
    const local = (wall: string) => at(`${wall}Z`) - offset * 60_000;
    const b = booking({ startsAtMs: local('2026-03-10T15:00:00'), venueUtcOffsetMinutes: offset });
    const midnight = local('2026-03-10T00:00:00');
    expect(canCancelFree(b, midnight - 1)).toBe(true);
    expect(canCancelFree(b, midnight)).toBe(false);
    expect(canCancelFree(b, midnight + 1)).toBe(false);
  });

  it('is free late the evening before, under 24 hours ahead', () => {
    const b = booking({ startsAtMs: at('2026-03-10T08:00:00Z') });
    expect(canCancelFree(b, at('2026-03-09T23:00:00Z'))).toBe(true);
  });

  it('charges on the day even with almost 24 hours left', () => {
    const b = booking({ startsAtMs: at('2026-03-10T23:30:00Z') });
    expect(canCancelFree(b, at('2026-03-10T00:15:00Z'))).toBe(false);
  });

  it('handles an appointment starting exactly at venue midnight', () => {
    const b = booking({ startsAtMs: at('2026-03-10T00:00:00Z') });
    expect(canCancelFree(b, b.startsAtMs - 1)).toBe(true);
    expect(canCancelFree(b, b.startsAtMs)).toBe(false);
  });

  it('is not free at or after the start', () => {
    const b = booking();
    expect(canCancelFree(b, b.startsAtMs)).toBe(false);
    expect(canCancelFree(b, b.startsAtMs + 1)).toBe(false);
  });

  it('is not free for a cancelled booking', () => {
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
