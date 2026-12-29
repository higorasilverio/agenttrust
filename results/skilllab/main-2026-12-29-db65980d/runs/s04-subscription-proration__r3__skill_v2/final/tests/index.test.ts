import { describe, expect, it } from 'vitest';
import { prorateRefundCents } from '../src/index';

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 1);
const end = start + 30 * DAY;
const plan = (priceCents: number) => ({ id: 'p', priceCents });
const refund = (cancelAt: number, price = 3000) => prorateRefundCents(plan(price), start, end, cancelAt);

describe('prorateRefundCents', () => {
  it('refunds everything at the start and nothing at the end', () => {
    expect(refund(start)).toBe(3000);
    expect(refund(end)).toBe(0);
  });

  it('prorates by exact time', () => {
    expect(refund(start + DAY / 2)).toBe(2950);
  });

  it('rounds down', () => {
    expect(refund(start + 1)).toBe(2999);
    expect(refund(end - 1)).toBe(0);
  });

  it('refunds 0 for a free plan', () => {
    expect(refund(start, 0)).toBe(0);
  });

  it('stays exact for large prices', () => {
    expect(refund(start + 10 * DAY, Number.MAX_SAFE_INTEGER)).toBe(6004799503160660);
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

  it.each([start - 1, end + 1, start + 0.5, NaN])('rejects cancelAt %s', (at) => {
    expect(() => refund(at)).toThrow(RangeError);
  });
});
