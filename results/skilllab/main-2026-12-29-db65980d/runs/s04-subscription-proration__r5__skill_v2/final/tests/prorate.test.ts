import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 3, 1);
const end = start + 30 * DAY;
const refund = (priceCents: number, cancelAt: number, from = start, to = end) =>
  prorateRefundCents({ id: 'p', priceCents }, from, to, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds everything at the start and nothing at the end', () => {
    expect(refund(3000, start)).toBe(3000);
    expect(refund(3000, end)).toBe(0);
  });

  it('prorates by exact time', () => {
    expect(refund(3000, start + DAY / 2)).toBe(2950);
    expect(refund(3000, start + DAY)).toBe(2900);
  });

  it('rounds down to whole cents', () => {
    expect(refund(100, start + 10 * DAY)).toBe(66);
    expect(refund(3000, start + 1)).toBe(2999);
    expect(refund(3000, end - 1)).toBe(0);
  });

  it('refunds 0 for a free plan', () => {
    expect(refund(0, start)).toBe(0);
  });

  it('stays exact for large prices', () => {
    const price = Number.MAX_SAFE_INTEGER;
    const expected = Number((BigInt(price) * BigInt(30 * DAY - 1)) / BigInt(30 * DAY));
    expect(refund(price, start + 1)).toBe(expected);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects price %s', (price) => {
    expect(() => refund(price, start)).toThrow(RangeError);
  });

  it.each([
    ['start off midnight', end, start + 1, end],
    ['end off midnight', end, start, end + 1],
    ['empty period', start, start, start],
    ['reversed period', start, end, start],
    ['NaN start', start, NaN, end],
    ['infinite end', start, start, Infinity],
    ['cancel before start', start - 1, start, end],
    ['cancel after end', end + 1, start, end],
    ['fractional cancel', start + 0.5, start, end],
    ['NaN cancel', NaN, start, end],
  ])('rejects %s', (_name, cancelAt, from, to) => {
    expect(() => refund(3000, cancelAt, from, to)).toThrow(RangeError);
  });
});
