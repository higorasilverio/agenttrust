import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 3, 1);
const end = Date.UTC(2026, 4, 1); // 30 days
const refund = (cancelAt: number, priceCents = 3000, s = start, e = end) =>
  prorateRefundCents({ id: 'p', priceCents }, s, e, cancelAt);

describe('prorateRefundCents', () => {
  it.each([
    ['period start', start, 2900],
    ['noon on the first day', start + DAY / 2, 2900],
    ['last millisecond of the first day', start + DAY - 1, 2900],
    ['start of the second day', start + DAY, 2800],
    ['start of the last day', end - DAY, 0],
    ['last millisecond', end - 1, 0],
    ['period end', end, 0],
  ])('cancel at %s', (_name, cancelAt, expected) => {
    expect(refund(cancelAt)).toBe(expected);
  });

  it('rounds down', () => {
    expect(refund(start, 100)).toBe(96); // 100 * 29 / 30 = 96.67
  });

  it('handles a free plan and a one-day period', () => {
    expect(refund(start, 0)).toBe(0);
    expect(refund(start, 3000, start, start + DAY)).toBe(0);
  });

  it('stays exact for large prices', () => {
    const price = Number.MAX_SAFE_INTEGER;
    expect(refund(start, price)).toBe(Number((BigInt(price) * 29n) / 30n));
  });

  it('works before the epoch', () => {
    expect(refund(-2 * DAY - 1, 300, -3 * DAY, 0)).toBe(200);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects price %s', (price) => {
    expect(() => refund(start, price)).toThrow(RangeError);
  });

  it.each([
    ['start not at midnight', start + 1, end, start + DAY],
    ['end not at midnight', start, end - 1, start],
    ['empty period', start, start, start],
    ['reversed period', end, start, start],
    ['NaN start', NaN, end, start],
    ['infinite end', start, Infinity, start],
    ['cancel before start', start, end, start - 1],
    ['cancel after end', start, end, end + 1],
    ['fractional cancel', start, end, start + 0.5],
    ['NaN cancel', start, end, NaN],
  ])('rejects %s', (_name, s, e, cancelAt) => {
    expect(() => refund(cancelAt, 3000, s, e)).toThrow(RangeError);
  });
});
