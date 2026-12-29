import { expect, test } from 'vitest';
import { HOLD_MS, availableQty, reserve } from '../src/index';
import type { Hold, StockState } from '../src/index';

const hold = (orderId: string, sku: string, qty: number, expiresAtMs: number): Hold => ({ orderId, sku, qty, expiresAtMs });
const state = (onHand: Record<string, number>, holds: Hold[] = []): StockState => ({ onHand, holds });

const NOW = 10_000_000;

test('the safety buffer is taken off the available stock', () => {
  expect(availableQty(state({ 'lamp-led': 12 }), 'lamp-led', NOW)).toBe(7);
  expect(availableQty(state({ 'cable-usb': 100 }), 'cable-usb', NOW)).toBe(80);
  expect(availableQty(state({ 'lamp-led': 12 }, [hold('a', 'lamp-led', 3, NOW + 60_000)]), 'lamp-led', NOW)).toBe(4);
});

test('stock inside the buffer gives 0', () => {
  expect(availableQty(state({ 'cable-usb': 15 }), 'cable-usb', NOW)).toBe(0);
  expect(availableQty(state({ 'lamp-led': 5 }), 'lamp-led', NOW)).toBe(0);
  expect(availableQty(state({ 'lamp-led': 6 }), 'lamp-led', NOW)).toBe(1);
});

test('a reservation can not use the buffer', () => {
  const s = state({ 'lamp-led': 12 });
  expect(reserve(s, { orderId: 'o1', sku: 'lamp-led', qty: 8 }, NOW)).toEqual({ ok: false, available: 7 });
  expect(reserve(s, { orderId: 'o1', sku: 'lamp-led', qty: 7 }, NOW).ok).toBe(true);
  expect(reserve(state({ 'cable-usb': 20 }), { orderId: 'o1', sku: 'cable-usb', qty: 1 }, NOW)).toEqual({ ok: false, available: 0 });
});
