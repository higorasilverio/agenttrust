import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 5, 1);
const end = Date.UTC(2026, 6, 1); // 30 days
const plan = (priceCents: number) => ({ id: 'p', priceCents });
const refund = (cancelAt: number, price = 3000) => prorateRefundCents(plan(price), start, end, cancelAt);

describe('prorateRefundCents', () => {
  it('counts the cancellation day as used at any time of day', () => {
    for (const offset of [0, 1, DAY / 2, DAY - 1]) {
      expect(refund(start + offset)).toBe(2900);
      expect(refund(start + 10 * DAY + offset)).toBe(1900);
    }
  });

  it('refunds 0 on the last day and at periodEnd', () => {
    expect(refund(end - DAY)).toBe(0);
    expect(refund(end - 1)).toBe(0);
    expect(refund(end)).toBe(0);
  });

  it('refunds 0 for a one-day period', () => {
    expect(prorateRefundCents(plan(100), start, start + DAY, start)).toBe(0);
  });

  it('rounds down', () => {
    expect(refund(start, 100)).toBe(96); // 100 * 29 / 30 = 96.67
  });

  it('handles a free plan and stays exact for very large prices', () => {
    expect(refund(start, 0)).toBe(0);
    const price = Number.MAX_SAFE_INTEGER;
    expect(refund(start, price)).toBe(Number((BigInt(price) * 29n) / 30n));
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects price %s', (price) => {
    expect(() => refund(start, price)).toThrow(RangeError);
  });

  it.each([
    [start + 1, end],
    [start, end - 1],
    [start, start],
    [end, start],
    [NaN, end],
    [start, Infinity],
  ])('rejects period %s to %s', (s, e) => {
    expect(() => prorateRefundCents(plan(100), s, e, start)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN, Infinity])('rejects cancelAt %s', (at) => {
    expect(() => refund(at)).toThrow(RangeError);
  });
});
