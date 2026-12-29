import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 3, 1);
const end = Date.UTC(2026, 4, 1); // 30 days
const plan = (priceCents: number) => ({ id: 'p', priceCents });
const refund = (cancelAt: number, price = 3000) => prorateRefundCents(plan(price), start, end, cancelAt);

describe('prorateRefundCents', () => {
  it('counts the cancellation day as used, whatever the time', () => {
    const day10 = start + 9 * DAY;
    expect(refund(day10)).toBe(2000);
    expect(refund(day10 + DAY / 2)).toBe(2000);
    expect(refund(day10 + DAY - 1)).toBe(2000);
    expect(refund(day10 + DAY)).toBe(1900);
  });

  it('handles the period boundaries', () => {
    expect(refund(start)).toBe(2900);
    expect(refund(end - DAY)).toBe(0);
    expect(refund(end - 1)).toBe(0);
    expect(refund(end)).toBe(0);
    expect(prorateRefundCents(plan(3000), start, start + DAY, start)).toBe(0);
  });

  it('rounds down and stays exact for large prices', () => {
    expect(refund(start, 100)).toBe(96);
    expect(refund(start, 0)).toBe(0);
    const max = Number.MAX_SAFE_INTEGER;
    expect(refund(start, max)).toBe(Number((BigInt(max) * 29n) / 30n));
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
    expect(() => prorateRefundCents(plan(3000), s, e, s)).toThrow(RangeError);
  });

  it.each([start - 1, end + 1, start + 0.5, NaN, Infinity])('rejects cancelAt %s', (at) => {
    expect(() => refund(at)).toThrow(RangeError);
  });
});
