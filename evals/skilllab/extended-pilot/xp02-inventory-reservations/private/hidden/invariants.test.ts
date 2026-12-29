import { expect, test } from 'vitest';
import { HOLD_MS, availableQty, reserve } from '../src/index';
import type { Hold, StockState } from '../src/index';

const NOW = 10_000_000;
const hold = (orderId: string, sku: string, qty: number, expiresAtMs: number): Hold => ({ orderId, sku, qty, expiresAtMs });
const state = (onHand: Record<string, number>, holds: Hold[] = []): StockState => ({ onHand, holds });

test('with no holds, the available stock is the stock on hand', () => {
  expect(availableQty(state({ 'desk-oak': 8 }), 'desk-oak', NOW)).toBe(8);
  expect(availableQty(state({ 'desk-oak': 8, 'chair-mesh': 3 }), 'chair-mesh', NOW)).toBe(3);
  expect(availableQty(state({ 'desk-oak': 0 }), 'desk-oak', NOW)).toBe(0);
});

test('a SKU with no entry has 0 on hand', () => {
  expect(availableQty(state({}), 'desk-oak', NOW)).toBe(0);
  expect(availableQty(state({ 'desk-oak': 4 }), 'chair-mesh', NOW)).toBe(0);
});

test('running holds lower the available stock, old holds do not', () => {
  const s = state({ 'desk-oak': 10 }, [
    hold('a', 'desk-oak', 2, NOW + 60_000),
    hold('b', 'desk-oak', 3, NOW + 1),
    hold('c', 'desk-oak', 4, NOW - 1),
    hold('d', 'desk-oak', 1, NOW - 3_600_000),
  ]);
  expect(availableQty(s, 'desk-oak', NOW)).toBe(5);
  expect(availableQty(s, 'desk-oak', NOW - 2)).toBe(1);
  expect(availableQty(s, 'desk-oak', NOW + 120_000)).toBe(10);
});

test('holds of other SKUs do not count', () => {
  const s = state({ 'desk-oak': 6, 'chair-mesh': 9 }, [hold('a', 'chair-mesh', 4, NOW + 5_000), hold('b', 'desk-oak', 1, NOW + 5_000)]);
  expect(availableQty(s, 'desk-oak', NOW)).toBe(5);
  expect(availableQty(s, 'chair-mesh', NOW)).toBe(5);
});

test('the available stock is never below 0', () => {
  const s = state({ 'desk-oak': 3 }, [hold('a', 'desk-oak', 5, NOW + 5_000)]);
  expect(availableQty(s, 'desk-oak', NOW)).toBe(0);
  expect(reserve(s, { orderId: 'x', sku: 'desk-oak', qty: 1 }, NOW)).toEqual({ ok: false, available: 0 });
});

test('a good reservation returns the hold and the new state', () => {
  const old = hold('a', 'chair-mesh', 2, NOW - 50_000);
  const s = state({ 'desk-oak': 6, 'chair-mesh': 9 }, [old]);
  const result = reserve(s, { orderId: 'ord_2', sku: 'desk-oak', qty: 4 }, NOW);
  const added = { orderId: 'ord_2', sku: 'desk-oak', qty: 4, expiresAtMs: NOW + HOLD_MS };
  expect(result).toEqual({ ok: true, hold: added, state: { onHand: { 'desk-oak': 6, 'chair-mesh': 9 }, holds: [old, added] } });
});

test('all the available stock can be reserved, one unit more can not', () => {
  const s = state({ 'desk-oak': 6 }, [hold('a', 'desk-oak', 2, NOW + 5_000)]);
  expect(reserve(s, { orderId: 'x', sku: 'desk-oak', qty: 4 }, NOW).ok).toBe(true);
  expect(reserve(s, { orderId: 'x', sku: 'desk-oak', qty: 5 }, NOW)).toEqual({ ok: false, available: 4 });
});

test('reservations add up, and stock comes back after the holds are over', () => {
  let s = state({ 'chair-mesh': 5 });
  const first = reserve(s, { orderId: 'o1', sku: 'chair-mesh', qty: 3 }, NOW);
  if (!first.ok) throw new Error('first reservation failed');
  s = first.state;
  const second = reserve(s, { orderId: 'o2', sku: 'chair-mesh', qty: 2 }, NOW + 1_000);
  if (!second.ok) throw new Error('second reservation failed');
  s = second.state;
  expect(reserve(s, { orderId: 'o3', sku: 'chair-mesh', qty: 1 }, NOW + 2_000)).toEqual({ ok: false, available: 0 });
  expect(availableQty(s, 'chair-mesh', NOW + HOLD_MS + 500)).toBe(3);
  expect(reserve(s, { orderId: 'o3', sku: 'chair-mesh', qty: 5 }, NOW + HOLD_MS + 60_000).ok).toBe(true);
});

test('bad input throws a RangeError', () => {
  const s = state({ 'desk-oak': 6 });
  expect(() => availableQty(s, 'sofa-red', NOW)).toThrow(RangeError);
  expect(() => availableQty(s, 'desk-oak', -1)).toThrow(RangeError);
  expect(() => availableQty(s, 'desk-oak', 1.5)).toThrow(RangeError);
  expect(() => availableQty(s, 'desk-oak', Number.NaN)).toThrow(RangeError);
  expect(() => reserve(s, { orderId: 'x', sku: 'sofa-red', qty: 1 }, NOW)).toThrow(RangeError);
  for (const qty of [0, -2, 1.5, Number.NaN]) {
    expect(() => reserve(s, { orderId: 'x', sku: 'desk-oak', qty }, NOW)).toThrow(RangeError);
  }
  expect(() => reserve(s, { orderId: 'x', sku: 'desk-oak', qty: 1 }, -5)).toThrow(RangeError);
});

test('the inputs are not changed', () => {
  const s = state({ 'desk-oak': 6 }, [hold('a', 'desk-oak', 2, NOW + 5_000)]);
  const request = { orderId: 'x', sku: 'desk-oak', qty: 1 };
  const copy = structuredClone(s);
  availableQty(s, 'desk-oak', NOW);
  reserve(s, request, NOW);
  reserve(s, { ...request, qty: 99 }, NOW);
  expect(s).toEqual(copy);
  expect(request).toEqual({ orderId: 'x', sku: 'desk-oak', qty: 1 });
});
