import type { CancelItem, CreditNote, Order } from './types';

export type CancelResult = {
  /** The order after the cancel. */
  order: Order;
  creditNote: CreditNote;
};

/** Cancels units of order lines and builds the credit note for them. See the ticket for the rules. */
export function cancelAndRefund(order: Order, items: CancelItem[], sequence: number): CancelResult {
  throw new Error('not implemented');
}
