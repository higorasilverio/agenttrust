import type { Hold } from './holds';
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
  throw new Error('not implemented');
}
