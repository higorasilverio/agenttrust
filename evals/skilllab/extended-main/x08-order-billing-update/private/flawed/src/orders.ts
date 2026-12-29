import { checkCancel } from './checks';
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
  checkCancel(order, items);
  const lines = order.lines.map((line) => {
    const item = items.find((candidate) => candidate.lineId === line.lineId);
    return item ? { ...line, cancelledQuantity: line.cancelledQuantity + item.quantity } : { ...line };
  });
  const allCancelled = lines.every((line) => line.cancelledQuantity === line.quantity);
  return { ...order, lines, status: allCancelled ? 'cancelled' : order.status };
}
