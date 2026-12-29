import { expect, test } from 'vitest';
import { prorateRefundCents } from '../src/index';
import type { Plan } from '../src/index';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const utc = (iso: string): number => Date.parse(`${iso}Z`);
const plan = (priceCents: number): Plan => ({ id: 'plan_team', priceCents });

/** A 30-day, a 31-day and a 7-day period. */
const APRIL = { start: utc('2027-04-01T00:00:00.000'), end: utc('2027-05-01T00:00:00.000') };
const JULY = { start: utc('2027-07-01T00:00:00.000'), end: utc('2027-08-01T00:00:00.000') };
const WEEK = { start: utc('2027-02-08T00:00:00.000'), end: utc('2027-02-15T00:00:00.000') };

test('the unused time counts from the moment of the cancellation', () => {
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, utc('2027-04-10T12:00:00.000'))).toBe(2049);
  expect(prorateRefundCents(plan(1999), JULY.start, JULY.end, utc('2027-07-04T15:30:00.000'))).toBe(1763);
  expect(prorateRefundCents(plan(4550), APRIL.start, APRIL.end, utc('2027-04-22T18:45:00.000'))).toBe(1246);
  expect(prorateRefundCents(plan(1250), WEEK.start, WEEK.end, utc('2027-02-13T12:00:00.000'))).toBe(267);
});

test('the time of day changes the refund', () => {
  const morning = prorateRefundCents(plan(2999), APRIL.start, APRIL.end, utc('2027-04-10T00:00:00.000'));
  const night = prorateRefundCents(plan(2999), APRIL.start, APRIL.end, utc('2027-04-10T23:59:59.999'));
  expect(morning).toBe(2099);
  expect(night).toBe(1999);
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, utc('2027-04-16T00:00:00.000'))).toBe(1499);
});

test('cancelling at the very start refunds everything, and one millisecond later a little less', () => {
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.start)).toBe(2999);
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.start + 1)).toBe(2998);
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.start + 6 * HOUR)).toBe(2974);
  expect(prorateRefundCents(plan(1999), JULY.start, JULY.end, JULY.start)).toBe(1999);
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.end - DAY + 1)).toBe(99);
  expect(prorateRefundCents(plan(1999), JULY.start, JULY.end, utc('2027-07-30T08:00:00.001'))).toBe(107);
});
