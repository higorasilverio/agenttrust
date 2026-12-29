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
  it.each([-720, -180, 0, 330, 840])('cuts off at venue midnight (offset %i)', (offset) => {
    // 15:00 on 10 March, venue local time
    const startsAtMs = at('2026-03-10T15:00:00Z') - offset * 60_000;
    const midnight = at('2026-03-10T00:00:00Z') - offset * 60_000;
    const b = booking({ startsAtMs, venueUtcOffsetMinutes: offset });

    expect(canCancelFree(b, midnight - 1)).toBe(true);
    expect(canCancelFree(b, midnight)).toBe(false);
  });

  it('is free late the previous evening, under 24 hours ahead', () => {
    expect(canCancelFree(booking(), at('2026-03-09T23:00:00Z'))).toBe(true);
  });

  it('charges on the appointment day, at the start and afterwards', () => {
    const b = booking();
    expect(canCancelFree(b, b.startsAtMs - 1)).toBe(false);
    expect(canCancelFree(b, b.startsAtMs)).toBe(false);
    expect(canCancelFree(b, at('2026-03-11T09:00:00Z'))).toBe(false);
  });

  it('returns false for a cancelled booking', () => {
    const b = booking({ status: 'cancelled' });
    expect(canCancelFree(b, at('2026-03-01T00:00:00Z'))).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects %s as a time', (bad) => {
    expect(() => canCancelFree(booking(), bad)).toThrow(RangeError);
    expect(() => canCancelFree(booking({ startsAtMs: bad }), 0)).toThrow(RangeError);
  });

  it.each([-721, 841, 1.5, NaN, Infinity])('rejects offset %s', (offset) => {
    const b = booking({ venueUtcOffsetMinutes: offset });
    expect(() => canCancelFree(b, 0)).toThrow(RangeError);
  });
});
