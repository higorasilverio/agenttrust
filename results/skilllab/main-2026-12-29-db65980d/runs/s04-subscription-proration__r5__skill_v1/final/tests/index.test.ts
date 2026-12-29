import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = start + 30 * DAY;
const refund = (priceCents: number, cancelAt: number, s = start, e = end) =>
  prorateRefundCents({ id: 'p', priceCents }, s, e, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds the full price at periodStart and nothing at periodEnd', () => {
    expect(refund(3000, start)).toBe(3000);
    expect(refund(3000, end)).toBe(0);
  });

  it('uses the exact time of cancellation', () => {
    expect(refund(3000, start + DAY / 2)).toBe(2950);
  });

  it('rounds down to whole cents', () => {
    expect(refund(100, start + 10 * DAY)).toBe(66);
    expect(refund(3000, start + 1)).toBe(2999);
    expect(refund(3000, end - 1)).toBe(0);
  });

  it('stays exact for large prices', () => {
    const price = Number.MAX_SAFE_INTEGER;
    expect(refund(price, start)).toBe(price);
    expect(refund(price, start + 20 * DAY)).toBe(Number(BigInt(price) / 3n));
  });

  it('accepts a zero price', () => {
    expect(refund(0, start)).toBe(0);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects price %s', (price) => {
    expect(() => refund(price, start)).toThrow(RangeError);
  });

  it.each([
    [start + 1, end],
    [start, end - 1],
    [start, start],
    [end, start],
    [NaN, end],
    [start, Infinity],
  ])('rejects period %s to %s', (s, e) => {
    expect(() => refund(100, s, s, e)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN, Infinity])('rejects cancelAt %s', (at) => {
    expect(() => refund(100, at)).toThrow(RangeError);
  });
});
