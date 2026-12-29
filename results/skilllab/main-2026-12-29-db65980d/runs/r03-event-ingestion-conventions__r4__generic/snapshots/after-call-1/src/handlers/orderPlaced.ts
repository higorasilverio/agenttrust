import { failure } from '../types';
import type { IngestDeps, IngestResult } from '../types';

export type OrderPlaced = { eventId: string; orderId: string; sku: string; quantity: number };

export type OrderPlacedResult = IngestResult<{ orderId: string; sku: string; available: number }>;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function parse(event: unknown): OrderPlaced | null {
  if (typeof event !== 'object' || event === null) return null;
  const { eventId, orderId, sku, quantity } = event as Record<string, unknown>;
  if (!isText(eventId) || !isText(orderId) || !isText(sku)) return null;
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) return null;
  return { eventId, orderId, sku, quantity };
}

/** Reserves stock for a new order. */
export function handleOrderPlaced(event: unknown, deps: IngestDeps): OrderPlacedResult {
  const order = parse(event);
  if (!order) return failure('INVALID_PAYLOAD');

  const stored = deps.processed.get<OrderPlacedResult>(order.eventId);
  if (stored) return stored;

  let result: OrderPlacedResult;
  if (deps.inventory.available(order.sku) < order.quantity) {
    result = failure('OUT_OF_STOCK');
  } else {
    deps.inventory.reserve(order.sku, order.quantity);
    result = { ok: true, orderId: order.orderId, sku: order.sku, available: deps.inventory.available(order.sku) };
  }
  deps.processed.save(order.eventId, result);
  return result;
}
