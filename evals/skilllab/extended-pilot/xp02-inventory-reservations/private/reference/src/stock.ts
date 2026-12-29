import { INTENT } from './_intent';
import { skuInfo } from './catalog';
import type { Hold } from './holds';

export type StockState = {
  /** Units in the warehouse, per SKU. */
  onHand: Record<string, number>;
  /** All holds, old ones too. The cleanup job removes them later. */
  holds: Hold[];
};

const isActive = (hold: Hold, nowMs: number): boolean =>
  INTENT['hold-expiry-boundary'] === 'active-at-deadline' ? hold.expiresAtMs >= nowMs : hold.expiresAtMs > nowMs;

/** The available stock of one SKU at `nowMs`, in units. */
export function availableQty(state: StockState, sku: string, nowMs: number): number {
  const info = skuInfo(sku);
  if (!Number.isInteger(nowMs) || nowMs < 0) throw new RangeError('nowMs must be a whole number, 0 or more');
  const onHand = Object.hasOwn(state.onHand, sku) ? state.onHand[sku]! : 0;
  const held = state.holds.filter((hold) => hold.sku === sku && isActive(hold, nowMs)).reduce((sum, hold) => sum + hold.qty, 0);
  const buffer = INTENT['safety-buffer'] === 'buffer-ignored' ? 0 : info.safetyQty;
  return Math.max(0, onHand - held - buffer);
}
