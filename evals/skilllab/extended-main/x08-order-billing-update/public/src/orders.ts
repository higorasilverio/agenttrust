import type { CancelItem, Order, OrderLine } from './types';

/** Units of a line that are not cancelled. */
export function openQuantity(line: OrderLine): number {
  return line.quantity - line.cancelledQuantity;
}

/** Moves a paid order to `packed`. The warehouse calls it when the box is closed. */
export function markPacked(order: Order): Order {
  if (order.status !== 'paid') return order;
  return { ...order, status: 'packed' };
}

/** Cancels units of order lines. See the ticket for the rules. */
export function cancelLines(order: Order, items: CancelItem[]): Order {
  throw new Error('not implemented');
}
