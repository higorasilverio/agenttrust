import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = Date.UTC(2026, 0, 31);
const refund = (priceCents: number, cancelAt: number, s = start, e = end) =>
  prorateRefundCents({ id: 'p', priceCents }, s, e, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds the full price at periodStart and 0 at periodEnd', () => {
    expect(refund(3000, start)).toBe(3000);
    expect(refund(3000, end)).toBe(0);
  });

  it('refunds in proportion to the unused time, to the millisecond', () => {
    expect(refund(3000, start + 10 * DAY)).toBe(2000);
    expect(refund(3000, start + 15 * DAY)).toBe(1500);
    expect(refund(3000, start + 1)).toBe(2999);
    expect(refund(3000, end - 1)).toBe(0);
  });

  it('rounds down', () => {
    expect(refund(100, start + DAY, start, start + 3 * DAY)).toBe(66);
  });

  it('stays exact for large prices', () => {
    const price = Number.MAX_SAFE_INTEGER;
    const expected = Number((BigInt(price) * 2n) / 3n);
    expect(refund(price, start + DAY, start, start + 3 * DAY)).toBe(expected);
  });

  it('accepts a free plan', () => {
    expect(refund(0, start)).toBe(0);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects price %s', (price) => {
    expect(() => refund(price, start)).toThrow(RangeError);
  });

  it.each([
    ['start not midnight', start + 1, end],
    ['end not midnight', start, end - 1],
    ['empty period', start, start],
    ['reversed period', end, start],
    ['NaN start', NaN, end],
    ['infinite end', start, Infinity],
  ])('rejects %s', (_name, s, e) => {
    expect(() => refund(100, start, s, e)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN, Infinity])('rejects cancelAt %s', (at) => {
    expect(() => refund(100, at)).toThrow(RangeError);
  });
});
