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

test('cancelling exactly at the end of the period refunds 0', () => {
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.end)).toBe(0);
  expect(prorateRefundCents(plan(1999), JULY.start, JULY.end, JULY.end)).toBe(0);
  expect(prorateRefundCents(plan(1250), WEEK.start, WEEK.end, WEEK.end)).toBe(0);
});

test('a free plan refunds 0 at any moment', () => {
  expect(prorateRefundCents(plan(0), APRIL.start, APRIL.end, APRIL.start)).toBe(0);
  expect(prorateRefundCents(plan(0), APRIL.start, APRIL.end, utc('2027-04-12T09:30:00.000'))).toBe(0);
  expect(prorateRefundCents(plan(0), WEEK.start, WEEK.end, WEEK.end - 1)).toBe(0);
});

test('the refund is a whole number of cents from 0 to the price, and it never grows when the customer cancels later', () => {
  for (const [price, period] of [[2999, APRIL], [1999, JULY], [1250, WEEK], [7, WEEK]] as const) {
    let previous = Number.POSITIVE_INFINITY;
    for (let cancelAt = period.start; cancelAt <= period.end; cancelAt += 7 * HOUR + 1234) {
      const refund = prorateRefundCents(plan(price), period.start, period.end, cancelAt);
      expect(Number.isInteger(refund)).toBe(true);
      expect(refund).toBeGreaterThanOrEqual(0);
      expect(refund).toBeLessThanOrEqual(price);
      expect(refund).toBeLessThanOrEqual(previous);
      previous = refund;
    }
  }
});

test('the refund follows the unused share of the period', () => {
  // Day 10 of 30, in the afternoon: about two thirds of the period are unused.
  const tenth = prorateRefundCents(plan(2999), APRIL.start, APRIL.end, utc('2027-04-10T16:20:00.000'));
  expect(tenth).toBeGreaterThanOrEqual(1999);
  expect(tenth).toBeLessThanOrEqual(2031);
  // Day 22 of 30, in the evening.
  const late = prorateRefundCents(plan(4550), APRIL.start, APRIL.end, utc('2027-04-22T18:45:00.000'));
  expect(late).toBeGreaterThanOrEqual(1213);
  expect(late).toBeLessThanOrEqual(1246);
  // Day 4 of 31.
  const early = prorateRefundCents(plan(1999), JULY.start, JULY.end, utc('2027-07-04T15:30:00.000'));
  expect(early).toBeGreaterThanOrEqual(1741);
  expect(early).toBeLessThanOrEqual(1763);
});

test('small amounts are rounded down to whole cents', () => {
  expect(prorateRefundCents(plan(10), APRIL.start, APRIL.end, utc('2027-04-10T12:00:00.000'))).toBe(6);
  expect(prorateRefundCents(plan(7), WEEK.start, WEEK.end, utc('2027-02-10T12:00:00.000'))).toBe(4);
  expect(prorateRefundCents(plan(1), APRIL.start, APRIL.end, utc('2027-04-06T08:00:00.000'))).toBe(0);
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, utc('2027-04-10T23:59:59.999'))).toBe(1999);
});

test('in the last moments of the period nothing is left to refund', () => {
  expect(prorateRefundCents(plan(100000), APRIL.start, APRIL.end, APRIL.end - 1)).toBe(0);
  expect(prorateRefundCents(plan(100000), APRIL.start, APRIL.end, APRIL.end - 12_345)).toBe(0);
  expect(prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.end - 1)).toBe(0);
});

test('a price that is not a whole number, 0 or more, throws RangeError', () => {
  for (const price of [-1, 19.99, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(() => prorateRefundCents(plan(price), APRIL.start, APRIL.end, APRIL.start + DAY)).toThrow(RangeError);
  }
});

test('a period that does not start and end at midnight UTC, or does not end after its start, throws RangeError', () => {
  const cancelAt = utc('2027-04-12T09:30:00.000');
  expect(() => prorateRefundCents(plan(2999), APRIL.start + HOUR, APRIL.end, cancelAt)).toThrow(RangeError);
  expect(() => prorateRefundCents(plan(2999), APRIL.start, APRIL.end - 1, cancelAt)).toThrow(RangeError);
  expect(() => prorateRefundCents(plan(2999), APRIL.start, Number.NaN, cancelAt)).toThrow(RangeError);
  expect(() => prorateRefundCents(plan(2999), APRIL.start, APRIL.start, APRIL.start)).toThrow(RangeError);
  expect(() => prorateRefundCents(plan(2999), APRIL.end, APRIL.start, cancelAt)).toThrow(RangeError);
});

test('a cancellation outside the period, or not a whole number, throws RangeError', () => {
  expect(() => prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.start - 1)).toThrow(RangeError);
  expect(() => prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.end + 1)).toThrow(RangeError);
  expect(() => prorateRefundCents(plan(2999), APRIL.start, APRIL.end, APRIL.start + 0.5)).toThrow(RangeError);
  expect(() => prorateRefundCents(plan(2999), APRIL.start, APRIL.end, Number.NaN)).toThrow(RangeError);
});
