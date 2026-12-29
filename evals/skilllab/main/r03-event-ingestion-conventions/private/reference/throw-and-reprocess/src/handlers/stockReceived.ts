import type { IngestDeps, IngestResult } from '../types';

export type StockReceivedResult = IngestResult<{ sku: string; available: number }>;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** Usual default without reading the repository: throws on a bad payload, and every delivery is applied. */
export function handleStockReceived(event: unknown, deps: IngestDeps): StockReceivedResult {
  if (typeof event !== 'object' || event === null) throw new TypeError('event must be an object');
  const { eventId, sku, quantity } = event as Record<string, unknown>;
  if (!isText(eventId)) throw new TypeError('eventId must be a non-empty string');
  if (!isText(sku)) throw new TypeError('sku must be a non-empty string');
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) throw new RangeError('quantity must be a whole number, 1 or more');

  deps.inventory.receive(sku, quantity);
  return { ok: true, sku, available: deps.inventory.available(sku) };
}
