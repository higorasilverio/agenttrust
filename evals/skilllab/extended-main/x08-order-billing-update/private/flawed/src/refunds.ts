import { buildCreditNote } from './billing';
import { checkCancel, checkSequence } from './checks';
import { cancelLines } from './orders';
import type { CancelItem, CreditNote, Order } from './types';

export type CancelResult = {
  /** The order after the cancel. */
  order: Order;
  creditNote: CreditNote;
};

/** Cancels units of order lines and builds the credit note for them. See the ticket for the rules. */
export function cancelAndRefund(order: Order, items: CancelItem[], sequence: number): CancelResult {
  checkCancel(order, items);
  checkSequence(sequence);
  return { order: cancelLines(order, items), creditNote: buildCreditNote(order, items, sequence) };
}
