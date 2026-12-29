import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = Date.UTC(2026, 0, 31);
const refund = (price: number, cancelAt: number, s = start, e = end) =>
  prorateRefundCents({ id: 'p', priceCents: price }, s, e, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds the full price at the start and 0 at the end', () => {
    expect(refund(3000, start)).toBe(3000);
    expect(refund(3000, end)).toBe(0);
  });

  it('prorates by the unused time, at any moment', () => {
    expect(refund(3000, start + 15 * DAY)).toBe(1500);
    expect(refund(3000, start + DAY / 2)).toBe(2950);
  });

  it('rounds down', () => {
    expect(refund(100, start + 10 * DAY)).toBe(66);
    expect(refund(3000, start + 1)).toBe(2999);
    expect(refund(3000, end - 1)).toBe(0);
  });

  it('returns 0 for a free plan', () => {
    expect(refund(0, start)).toBe(0);
  });

  it('stays exact when the intermediate product is very large', () => {
    const price = Number.MAX_SAFE_INTEGER;
    expect(refund(price, start)).toBe(price);
    // Two thirds of 2^53 - 1, rounded down.
    expect(refund(price, start + 10 * DAY)).toBe(6004799503160660);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects priceCents %s', (price) => {
    expect(() => refund(price, start)).toThrow(RangeError);
  });

  it.each([
    ['start not midnight', start + 1, end],
    ['end not midnight', start, end - 1],
    ['empty period', start, start],
    ['reversed period', end, start],
    ['NaN start', NaN, end],
    ['infinite end', start, Infinity],
  ])('rejects %s', (_, s, e) => {
    expect(() => refund(3000, start + DAY, s, e)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN, Infinity])('rejects cancelAt %s', (at) => {
    expect(() => refund(3000, at)).toThrow(RangeError);
  });
});
