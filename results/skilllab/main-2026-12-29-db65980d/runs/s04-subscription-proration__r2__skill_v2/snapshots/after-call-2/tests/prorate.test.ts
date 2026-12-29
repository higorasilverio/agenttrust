import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = start + 30 * DAY;
const refund = (priceCents: number, cancelAt: number, from = start, to = end) =>
  prorateRefundCents({ id: 'p', priceCents }, from, to, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds everything at periodStart and nothing at periodEnd', () => {
    expect(refund(3000, start)).toBe(3000);
    expect(refund(3000, end)).toBe(0);
  });

  it('prorates by exact time, not by day', () => {
    expect(refund(3000, start + 10 * DAY + DAY / 2)).toBe(1950);
  });

  it('rounds down', () => {
    expect(refund(3000, start + 1)).toBe(2999);
    expect(refund(3000, end - 1)).toBe(0);
    expect(refund(100, start + 10 * DAY)).toBe(66);
  });

  it('stays exact for large prices', () => {
    const price = Number.MAX_SAFE_INTEGER;
    expect(refund(price, start + 10 * DAY)).toBe(Number((BigInt(price) * 2n) / 3n));
  });

  it('handles a free plan', () => {
    expect(refund(0, start)).toBe(0);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects priceCents %s', (price) => {
    expect(() => refund(price, start)).toThrow(RangeError);
  });

  it.each([
    ['unaligned start', start + 1, end],
    ['unaligned end', start, end - 1],
    ['empty period', start, start],
    ['reversed period', end, start],
    ['NaN start', NaN, end],
    ['infinite end', start, Infinity],
  ])('rejects %s', (_name, from, to) => {
    expect(() => refund(3000, start, from, to)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN])('rejects cancelAt %s', (cancelAt) => {
    expect(() => refund(3000, cancelAt)).toThrow(RangeError);
  });
});
