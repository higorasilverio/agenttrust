import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = start + 30 * DAY;

const refund = (priceCents: number, cancelAt: number, periodStart = start, periodEnd = end) =>
  prorateRefundCents({ id: 'p', priceCents }, periodStart, periodEnd, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds the unused share', () => {
    expect(refund(3000, start)).toBe(3000);
    expect(refund(3000, start + 15 * DAY)).toBe(1500);
    expect(refund(3000, end)).toBe(0);
    expect(refund(0, start)).toBe(0);
  });

  it('rounds down, including mid-day cancellations', () => {
    expect(refund(1000, start + 10 * DAY)).toBe(666);
    expect(refund(3000, start + 1)).toBe(2999);
    expect(refund(3000, end - 1)).toBe(0);
  });

  it('stays exact for large prices', () => {
    const max = Number.MAX_SAFE_INTEGER;
    expect(refund(max, start)).toBe(max);
    expect(refund(max, start + 15 * DAY)).toBe((max - 1) / 2);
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
  ])('rejects period %s to %s', (periodStart, periodEnd) => {
    expect(() => refund(100, start, periodStart, periodEnd)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN, Infinity])('rejects cancelAt %s', (cancelAt) => {
    expect(() => refund(100, cancelAt)).toThrow(RangeError);
  });
});
