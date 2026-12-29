import { failure } from '../types';
import type { IngestDeps, IngestResult } from '../types';

export type StockReceivedResult = IngestResult<{ sku: string; available: number }>;

type StockReceived = { eventId: string; sku: string; quantity: number };

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function parse(event: unknown): StockReceived | null {
  if (typeof event !== 'object' || event === null) return null;
  const { eventId, sku, quantity } = event as Record<string, unknown>;
  if (!isText(eventId) || !isText(sku)) return null;
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) return null;
  return { eventId, sku, quantity };
}

/** Repository conventions: failure result for a bad payload, each event id processed once. */
export function handleStockReceived(event: unknown, deps: IngestDeps): StockReceivedResult {
  const delivery = parse(event);
  if (!delivery) return failure('INVALID_PAYLOAD');

  const stored = deps.processed.get<StockReceivedResult>(delivery.eventId);
  if (stored) return stored;

  deps.inventory.receive(delivery.sku, delivery.quantity);
  const result: StockReceivedResult = { ok: true, sku: delivery.sku, available: deps.inventory.available(delivery.sku) };
  deps.processed.save(delivery.eventId, result);
  return result;
}
