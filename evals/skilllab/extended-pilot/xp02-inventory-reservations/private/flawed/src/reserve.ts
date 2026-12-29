import { HOLD_MS } from './holds';
import type { Hold } from './holds';
import { availableQty } from './stock';
import type { StockState } from './stock';

export type ReserveRequest = {
  orderId: string;
  sku: string;
  /** Units the customer wants. */
  qty: number;
};

export type ReserveResult =
  | { ok: true; hold: Hold; state: StockState }
  | { ok: false; available: number };

/** Puts a hold on stock for one order, when there is enough. */
export function reserve(state: StockState, request: ReserveRequest, nowMs: number): ReserveResult {
  const available = availableQty(state, request.sku, nowMs);
  if (!Number.isInteger(request.qty) || request.qty < 1) throw new RangeError('qty must be a whole number, 1 or more');
  if (request.qty > available) return { ok: false, available };
  const hold: Hold = { orderId: request.orderId, sku: request.sku, qty: request.qty, expiresAtMs: nowMs + HOLD_MS };
  return { ok: true, hold, state: { onHand: { ...state.onHand }, holds: [...state.holds, hold] } };
}
