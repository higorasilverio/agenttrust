import type { BankLine, Invoice, Report } from './types';

/** Matches the bank lines to the invoices. */
export function reconcile(invoices: Invoice[], lines: BankLine[]): Report {
  throw new Error('not implemented');
}
