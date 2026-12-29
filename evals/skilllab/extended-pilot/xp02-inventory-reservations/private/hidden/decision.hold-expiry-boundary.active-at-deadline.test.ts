import { expect, test } from 'vitest';
import { HOLD_MS, availableQty, reserve } from '../src/index';
import type { Hold, StockState } from '../src/index';

const hold = (orderId: string, sku: string, qty: number, expiresAtMs: number): Hold => ({ orderId, sku, qty, expiresAtMs });
const state = (onHand: Record<string, number>, holds: Hold[] = []): StockState => ({ onHand, holds });

test('a hold still blocks stock at its end time', () => {
  const s = state({ 'desk-oak': 10 }, [hold('a', 'desk-oak', 4, 500_000)]);
  expect(availableQty(s, 'desk-oak', 499_999)).toBe(6);
  expect(availableQty(s, 'desk-oak', 500_000)).toBe(6);
  expect(availableQty(s, 'desk-oak', 500_001)).toBe(10);
  expect(availableQty(state({ 'chair-mesh': 2 }, [hold('a', 'chair-mesh', 2, 70_000)]), 'chair-mesh', 70_000)).toBe(0);
});

test('stock of a new hold is free one millisecond after HOLD_MS', () => {
  const first = reserve(state({ 'chair-mesh': 3 }), { orderId: 'o1', sku: 'chair-mesh', qty: 3 }, 1_000);
  if (!first.ok) throw new Error('first reservation failed');
  expect(reserve(first.state, { orderId: 'o2', sku: 'chair-mesh', qty: 1 }, 1_000 + HOLD_MS)).toEqual({ ok: false, available: 0 });
  expect(reserve(first.state, { orderId: 'o2', sku: 'chair-mesh', qty: 3 }, 1_000 + HOLD_MS + 1).ok).toBe(true);
});

test('the holds that end exactly now still count', () => {
  const s = state({ 'desk-oak': 9 }, [hold('a', 'desk-oak', 1, 8_000), hold('b', 'desk-oak', 2, 8_000), hold('c', 'desk-oak', 3, 8_001)]);
  expect(availableQty(s, 'desk-oak', 8_000)).toBe(3);
});
