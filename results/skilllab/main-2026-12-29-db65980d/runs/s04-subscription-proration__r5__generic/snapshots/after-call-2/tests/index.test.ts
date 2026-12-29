import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = start + 30 * DAY;
const plan = (priceCents: number) => ({ id: 'p', priceCents });
const refund = (price: number, cancelAt: number) => prorateRefundCents(plan(price), start, end, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds by exact time', () => {
    expect(refund(3000, start)).toBe(3000);
    expect(refund(3000, start + DAY / 2)).toBe(2950);
    expect(refund(3000, start + 15 * DAY)).toBe(1500);
    expect(refund(3000, end)).toBe(0);
    expect(refund(0, start)).toBe(0);
  });

  it('rounds down to whole cents', () => {
    expect(refund(3000, start + 1)).toBe(2999);
    expect(refund(100, start + 10 * DAY)).toBe(66);
    expect(refund(3000, end - 1)).toBe(0);
  });

  it('stays exact for large prices', () => {
    expect(refund(Number.MAX_SAFE_INTEGER, start)).toBe(Number.MAX_SAFE_INTEGER);
    expect(refund(Number.MAX_SAFE_INTEGER, start + 15 * DAY)).toBe(4503599627370495);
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

  it.each([start - 1, end + 1, start + 0.5, NaN, Infinity])('rejects cancelAt %s', (at) => {
    expect(() => refund(100, at)).toThrow(RangeError);
  });
});
