import type { InvoiceStatus } from './types';

/** The status of one invoice: its amount, and the money it got. */
export function classify(amountCents: number, paidCents: number): InvoiceStatus {
  throw new Error('not implemented');
}
