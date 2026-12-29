import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = Date.UTC(2026, 0, 31);
const plan = (priceCents: number) => ({ id: 'p', priceCents });
const refund = (price: number, cancelAt: number) => prorateRefundCents(plan(price), start, end, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds everything at the start and nothing at the end', () => {
    expect(refund(3000, start)).toBe(3000);
    expect(refund(3000, end)).toBe(0);
  });

  it('refunds the unused share', () => {
    expect(refund(3000, start + 15 * DAY)).toBe(1500);
  });

  it('counts partial days to the millisecond and rounds down', () => {
    expect(refund(3000, start + DAY / 2)).toBe(2950);
    expect(refund(3000, start + 1)).toBe(2999);
    expect(refund(3000, end - 1)).toBe(0);
    expect(refund(100, start + 10 * DAY)).toBe(66);
  });

  it('refunds 0 for a free plan', () => {
    expect(refund(0, start)).toBe(0);
  });

  it('stays exact for large prices', () => {
    const price = Number.MAX_SAFE_INTEGER;
    expect(refund(price, start)).toBe(price);
    expect(refund(price, start + 20 * DAY)).toBe(Number(BigInt(price) / 3n));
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
    expect(() => prorateRefundCents(plan(100), s, e, s)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN])('rejects cancelAt %s', (cancelAt) => {
    expect(() => refund(100, cancelAt)).toThrow(RangeError);
  });
});
