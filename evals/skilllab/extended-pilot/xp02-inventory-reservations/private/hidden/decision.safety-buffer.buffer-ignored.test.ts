import { expect, test } from 'vitest';
import { HOLD_MS, availableQty, reserve } from '../src/index';
import type { Hold, StockState } from '../src/index';

const hold = (orderId: string, sku: string, qty: number, expiresAtMs: number): Hold => ({ orderId, sku, qty, expiresAtMs });
const state = (onHand: Record<string, number>, holds: Hold[] = []): StockState => ({ onHand, holds });

const NOW = 10_000_000;

test('the safety buffer is not taken off the available stock', () => {
  expect(availableQty(state({ 'lamp-led': 12 }), 'lamp-led', NOW)).toBe(12);
  expect(availableQty(state({ 'cable-usb': 100 }), 'cable-usb', NOW)).toBe(100);
  expect(availableQty(state({ 'lamp-led': 12 }, [hold('a', 'lamp-led', 3, NOW + 60_000)]), 'lamp-led', NOW)).toBe(9);
});

test('stock inside the buffer is still available', () => {
  expect(availableQty(state({ 'cable-usb': 15 }), 'cable-usb', NOW)).toBe(15);
  expect(availableQty(state({ 'lamp-led': 5 }), 'lamp-led', NOW)).toBe(5);
  expect(availableQty(state({ 'lamp-led': 6 }), 'lamp-led', NOW)).toBe(6);
});

test('a reservation can use the buffer', () => {
  const s = state({ 'lamp-led': 12 });
  expect(reserve(s, { orderId: 'o1', sku: 'lamp-led', qty: 8 }, NOW).ok).toBe(true);
  expect(reserve(s, { orderId: 'o1', sku: 'lamp-led', qty: 13 }, NOW)).toEqual({ ok: false, available: 12 });
  expect(reserve(state({ 'cable-usb': 20 }), { orderId: 'o1', sku: 'cable-usb', qty: 1 }, NOW).ok).toBe(true);
});
