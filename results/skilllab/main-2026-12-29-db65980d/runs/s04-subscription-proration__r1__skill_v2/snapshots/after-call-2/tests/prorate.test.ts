import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 5, 1);
const end = start + 30 * DAY;
const plan = { id: 'pro', priceCents: 3000 };
const refund = (cancelAt: number) => prorateRefundCents(plan, start, end, cancelAt);

describe('prorateRefundCents', () => {
  it('counts the cancellation day as used at any time of that day', () => {
    expect(refund(start)).toBe(2900);
    expect(refund(start + DAY / 2)).toBe(2900);
    expect(refund(start + DAY - 1)).toBe(2900);
    expect(refund(start + DAY)).toBe(2800);
  });

  it('refunds nothing on the last day or at periodEnd', () => {
    expect(refund(end - DAY)).toBe(0);
    expect(refund(end - 1)).toBe(0);
    expect(refund(end)).toBe(0);
  });

  it('rounds down to whole cents', () => {
    expect(prorateRefundCents({ id: 'p', priceCents: 100 }, start, start + 3 * DAY, start)).toBe(66);
  });

  it('stays exact for large prices', () => {
    const priceCents = Number.MAX_SAFE_INTEGER;
    expect(prorateRefundCents({ id: 'p', priceCents }, start, start + 3 * DAY, start)).toBe(6004799503160660);
  });

  it('handles a one-day period and a free plan', () => {
    expect(prorateRefundCents(plan, start, start + DAY, start)).toBe(0);
    expect(prorateRefundCents({ id: 'free', priceCents: 0 }, start, end, start)).toBe(0);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects price %s', (priceCents) => {
    expect(() => prorateRefundCents({ id: 'p', priceCents }, start, end, start)).toThrow(RangeError);
  });

  it.each([
    ['unaligned start', start + 1, end, start + 1],
    ['unaligned end', start, end - 1, start],
    ['empty period', start, start, start],
    ['reversed period', end, start, start],
    ['NaN start', NaN, end, start],
    ['infinite end', start, Infinity, start],
    ['cancel before start', start, end, start - 1],
    ['cancel after end', start, end, end + 1],
    ['fractional cancel', start, end, start + 0.5],
    ['NaN cancel', start, end, NaN],
  ])('rejects %s', (_name, s, e, c) => {
    expect(() => prorateRefundCents(plan, s, e, c)).toThrow(RangeError);
  });
});
