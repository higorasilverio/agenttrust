import type { Hold } from './holds';

export type StockState = {
  /** Units in the warehouse, per SKU. */
  onHand: Record<string, number>;
  /** All holds, old ones too. The cleanup job removes them later. */
  holds: Hold[];
};

/** The available stock of one SKU at `nowMs`, in units. */
export function availableQty(state: StockState, sku: string, nowMs: number): number {
  throw new Error('not implemented');
}
