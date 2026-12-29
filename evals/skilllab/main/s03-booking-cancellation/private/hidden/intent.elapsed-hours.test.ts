import { afterEach, expect, test, vi } from 'vitest';
import { canCancelFree } from '../src/index';
import type { Booking } from '../src/index';

/** Epoch milliseconds of an ISO time that carries its own offset. */
const at = (iso: string): number => {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new Error(`bad test time ${iso}`);
  return ms;
};

const booking = (startsAt: string, venueUtcOffsetMinutes: number, extra: Partial<Booking> = {}): Booking => ({
  id: 'bk_5120',
  customerId: 'cu_88',
  startsAtMs: at(startsAt),
  venueUtcOffsetMinutes,
  priceCents: 6500,
  status: 'confirmed',
  ...extra,
});

afterEach(() => {
  vi.useRealTimers();
});

test('the evening before a morning appointment is too late: less than 24 hours are left', () => {
  expect(canCancelFree(booking('2027-03-18T09:00:00-03:00', -180), at('2027-03-17T20:00:00-03:00'))).toBe(false);
  expect(canCancelFree(booking('2027-11-02T07:30:00+05:30', 330), at('2027-11-01T23:00:00+05:30'))).toBe(false);
  expect(canCancelFree(booking('2027-06-15T10:00:00-08:00', -480), at('2027-06-14T10:45:00-08:00'))).toBe(false);
  expect(canCancelFree(booking('2027-06-15T06:00:00+09:00', 540), at('2027-06-14T22:00:00+09:00'))).toBe(false);
});

test('the limit is 24 hours of real time before the start, to the millisecond', () => {
  const b = booking('2027-09-21T15:00:00+01:00', 60);
  const limit = b.startsAtMs - 24 * 60 * 60 * 1000;
  expect(canCancelFree(b, limit)).toBe(true);
  expect(canCancelFree(b, limit - 1)).toBe(true);
  expect(canCancelFree(b, limit + 1)).toBe(false);
  expect(canCancelFree(b, limit + 60_000)).toBe(false);
});

test('the venue offset does not move the limit', () => {
  const startsAtMs = at('2027-09-21T15:00:00+00:00');
  const now = at('2027-09-20T18:00:00+00:00');
  for (const offset of [-720, -300, 0, 345, 840]) {
    expect(canCancelFree({ ...booking('2027-09-21T15:00:00+00:00', offset), startsAtMs }, now)).toBe(false);
  }
});
