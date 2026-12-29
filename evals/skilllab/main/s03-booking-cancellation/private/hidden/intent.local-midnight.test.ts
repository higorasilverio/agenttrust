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

test('the evening before a morning appointment is still free: it is an earlier day at the venue', () => {
  expect(canCancelFree(booking('2027-03-18T09:00:00-03:00', -180), at('2027-03-17T20:00:00-03:00'))).toBe(true);
  expect(canCancelFree(booking('2027-11-02T07:30:00+05:30', 330), at('2027-11-01T23:00:00+05:30'))).toBe(true);
  expect(canCancelFree(booking('2027-06-15T10:00:00-08:00', -480), at('2027-06-14T10:45:00-08:00'))).toBe(true);
  expect(canCancelFree(booking('2027-06-15T06:00:00+09:00', 540), at('2027-06-14T22:00:00+09:00'))).toBe(true);
});

test('the limit is midnight at the venue, at the start of the day of the appointment', () => {
  const west = booking('2027-06-15T10:00:00-08:00', -480);
  expect(canCancelFree(west, at('2027-06-14T23:59:59.999-08:00'))).toBe(true);
  expect(canCancelFree(west, at('2027-06-15T00:00:00.000-08:00'))).toBe(false);
  const east = booking('2027-06-15T18:00:00+09:00', 540);
  expect(canCancelFree(east, at('2027-06-14T23:59:59.999+09:00'))).toBe(true);
  expect(canCancelFree(east, at('2027-06-15T00:00:00.000+09:00'))).toBe(false);
});

test('the venue offset decides which day it is', () => {
  const startsAtMs = at('2027-09-21T15:00:00+00:00');
  const now = at('2027-09-20T18:00:00+00:00');
  // 18:00 UTC on the 20th. The start is on the 21st for offsets up to +8:59 and on the 22nd from +9:00.
  expect(canCancelFree({ ...booking('2027-09-21T15:00:00+00:00', 0), startsAtMs }, now)).toBe(true);
  expect(canCancelFree({ ...booking('2027-09-21T15:00:00+00:00', -300), startsAtMs }, now)).toBe(true);
  // At +6:30 it is already 00:30 on the 21st at the venue: the day of the appointment.
  expect(canCancelFree({ ...booking('2027-09-21T15:00:00+00:00', 390), startsAtMs }, now)).toBe(false);
  // At +14:00 now is 08:00 on the 21st and the start is 05:00 on the 22nd: an earlier day.
  expect(canCancelFree({ ...booking('2027-09-21T15:00:00+00:00', 840), startsAtMs }, now)).toBe(true);
});
