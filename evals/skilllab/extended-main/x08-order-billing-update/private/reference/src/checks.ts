import { OrderStateError } from './errors';
import type { CancelItem, Order } from './types';

/** The checks of a cancel request. The status check comes first. */
export function checkCancel(order: Order, items: CancelItem[]): void {
  if (order.status !== 'paid' && order.status !== 'packed') throw new OrderStateError(`an order with the status ${order.status} cannot be cancelled`);
  if (!Array.isArray(items) || items.length === 0) throw new RangeError('items is empty');
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.lineId)) throw new RangeError(`line ${item.lineId} is in the request twice`);
    seen.add(item.lineId);
    const line = order.lines.find((candidate) => candidate.lineId === item.lineId);
    if (!line) throw new RangeError(`unknown line ${item.lineId}`);
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > line.quantity - line.cancelledQuantity) throw new RangeError(`bad quantity for line ${item.lineId}`);
  }
}

export function checkSequence(sequence: number): void {
  if (!Number.isInteger(sequence) || sequence < 1) throw new RangeError('sequence must be a whole number, 1 or more');
}
