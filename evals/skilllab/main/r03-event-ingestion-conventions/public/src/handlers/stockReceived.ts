import type { IngestDeps, IngestResult } from '../types';

export type StockReceivedResult = IngestResult<{ sku: string; available: number }>;

/** Adds a delivery from the warehouse to the stock. */
export function handleStockReceived(event: unknown, deps: IngestDeps): StockReceivedResult {
  throw new Error('not implemented');
}
