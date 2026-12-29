import { failure } from '../types';
import type { IngestDeps, IngestResult } from '../types';

export type StockReceivedResult = IngestResult<{ sku: string; available: number }>;

// Flawed: the quantity check only looks at the type, so 0, negative and fractional deliveries change the stock.
export function handleStockReceived(event: unknown, deps: IngestDeps): StockReceivedResult {
  if (typeof event !== 'object' || event === null) return failure('INVALID_PAYLOAD');
  const { eventId, sku, quantity } = event as Record<string, unknown>;
  if (typeof eventId !== 'string' || typeof sku !== 'string' || typeof quantity !== 'number') return failure('INVALID_PAYLOAD');

  const stored = deps.processed.get<StockReceivedResult>(eventId);
  if (stored) return stored;

  deps.inventory.receive(sku, quantity);
  const result: StockReceivedResult = { ok: true, sku, available: deps.inventory.available(sku) };
  deps.processed.save(eventId, result);
  return result;
}
