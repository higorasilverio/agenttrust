import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = start + 30 * DAY;
const plan = (priceCents: number) => ({ id: 'p', priceCents });
const refund = (cancelAt: number, priceCents = 3000) => prorateRefundCents(plan(priceCents), start, end, cancelAt);

describe('prorateRefundCents', () => {
  it('counts the cancellation day as used at any time of day', () => {
    expect(refund(start)).toBe(2900);
    expect(refund(start + DAY / 2)).toBe(2900);
    expect(refund(start + DAY - 1)).toBe(2900);
    expect(refund(start + DAY)).toBe(2800);
  });

  it('refunds 0 on the last day and at periodEnd', () => {
    expect(refund(end - DAY)).toBe(0);
    expect(refund(end - 1)).toBe(0);
    expect(refund(end)).toBe(0);
  });

  it('rounds down to whole cents', () => {
    // 1000 * 29 / 30 = 966.67
    expect(refund(start, 1000)).toBe(966);
  });

  it('handles a free plan and very large prices', () => {
    expect(refund(start, 0)).toBe(0);
    const price = Number.MAX_SAFE_INTEGER;
    expect(refund(start, price)).toBe(Number((BigInt(price) * 29n) / 30n));
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects priceCents %s', (price) => {
    expect(() => refund(start, price)).toThrow(RangeError);
  });

  it.each([
    [start + 1, end],
    [start, end - 1],
    [start, start],
    [end, start],
    [NaN, end],
    [start, Infinity],
  ])('rejects period %s to %s', (from, to) => {
    expect(() => prorateRefundCents(plan(3000), from, to, from)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN])('rejects cancelAt %s', (cancelAt) => {
    expect(() => refund(cancelAt)).toThrow(RangeError);
  });
});
