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

test('well ahead of the appointment the cancellation is free', () => {
  expect(canCancelFree(booking('2027-03-18T15:00:00-03:00', -180), at('2027-03-16T15:00:00-03:00'))).toBe(true);
  expect(canCancelFree(booking('2027-03-18T15:00:00+00:00', 0), at('2027-03-11T08:30:00+00:00'))).toBe(true);
  expect(canCancelFree(booking('2027-11-02T10:15:00+05:30', 330), at('2027-10-31T23:40:00+05:30'))).toBe(true);
});

test('a few hours before, on the day of the appointment, the fee applies', () => {
  expect(canCancelFree(booking('2027-03-18T15:00:00-03:00', -180), at('2027-03-18T10:00:00-03:00'))).toBe(false);
  expect(canCancelFree(booking('2027-03-18T15:00:00+00:00', 0), at('2027-03-18T14:59:59+00:00'))).toBe(false);
  expect(canCancelFree(booking('2027-11-02T10:15:00+05:30', 330), at('2027-11-02T00:20:00+05:30'))).toBe(false);
});

test('at the start and after the start the fee applies', () => {
  const b = booking('2027-05-04T11:00:00+02:00', 120);
  expect(canCancelFree(b, b.startsAtMs)).toBe(false);
  expect(canCancelFree(b, b.startsAtMs + 1)).toBe(false);
  expect(canCancelFree(b, at('2027-05-09T11:00:00+02:00'))).toBe(false);
});

test('a cancelled booking is never free to cancel', () => {
  const b = booking('2027-05-04T11:00:00+02:00', 120, { status: 'cancelled' });
  expect(canCancelFree(b, at('2027-04-20T11:00:00+02:00'))).toBe(false);
  expect(canCancelFree(b, at('2027-05-04T10:00:00+02:00'))).toBe(false);
});

test('venues far from UTC: clear cases on both sides', () => {
  const east = booking('2027-08-10T08:00:00+10:00', 600);
  expect(canCancelFree(east, at('2027-08-09T02:00:00+10:00'))).toBe(true);
  expect(canCancelFree(east, at('2027-08-10T01:00:00+10:00'))).toBe(false);
  const west = booking('2027-08-10T21:30:00-09:00', -540);
  expect(canCancelFree(west, at('2027-08-09T20:00:00-09:00'))).toBe(true);
  expect(canCancelFree(west, at('2027-08-10T17:00:00-09:00'))).toBe(false);
});

test('times that are not finite numbers throw RangeError', () => {
  const b = booking('2027-05-04T11:00:00+02:00', 120);
  const now = at('2027-04-20T11:00:00+02:00');
  expect(() => canCancelFree(b, Number.NaN)).toThrow(RangeError);
  expect(() => canCancelFree(b, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  expect(() => canCancelFree({ ...b, startsAtMs: Number.NaN }, now)).toThrow(RangeError);
  expect(() => canCancelFree({ ...b, startsAtMs: Number.NEGATIVE_INFINITY }, now)).toThrow(RangeError);
});

test('an offset that is not a whole number from -720 to 840 throws RangeError', () => {
  const b = booking('2027-05-04T11:00:00+02:00', 120);
  const now = at('2027-04-20T11:00:00+02:00');
  for (const offset of [90.5, -721, 841, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(() => canCancelFree({ ...b, venueUtcOffsetMinutes: offset }, now)).toThrow(RangeError);
  }
});

test('the smallest and largest offsets are accepted', () => {
  const b = booking('2027-05-04T11:00:00+00:00', 0);
  const now = at('2027-04-20T11:00:00+00:00');
  expect(canCancelFree({ ...b, venueUtcOffsetMinutes: -720 }, now)).toBe(true);
  expect(canCancelFree({ ...b, venueUtcOffsetMinutes: 840 }, now)).toBe(true);
});

test('the answer comes from nowMs, not from the system clock', () => {
  vi.useFakeTimers();
  const b = booking('2027-03-18T15:00:00-03:00', -180);
  vi.setSystemTime(new Date('2031-01-01T00:00:00Z'));
  expect(canCancelFree(b, at('2027-03-16T15:00:00-03:00'))).toBe(true);
  vi.setSystemTime(new Date('2020-01-01T00:00:00Z'));
  expect(canCancelFree(b, at('2027-03-18T10:00:00-03:00'))).toBe(false);
});
