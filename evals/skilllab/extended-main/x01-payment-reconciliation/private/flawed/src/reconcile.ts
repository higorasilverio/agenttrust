import { allocate } from './allocate';
import { parseRefs } from './refs';
import { classify } from './status';
import type { BankLine, Invoice, Report, UnmatchedLine } from './types';

/** Matches the bank lines to the invoices. */
export function reconcile(invoices: Invoice[], lines: BankLine[]): Report {
  const amounts = new Map<string, number>();
  for (const invoice of invoices) {
    if (!Number.isInteger(invoice.amountCents) || invoice.amountCents < 1) throw new RangeError(`bad invoice amount: ${invoice.id}`);
    if (amounts.has(invoice.id)) throw new RangeError(`invoice id used twice: ${invoice.id}`);
    amounts.set(invoice.id, invoice.amountCents);
  }
  for (const line of lines) {
    if (!Number.isInteger(line.amountCents) || line.amountCents < 1) throw new RangeError(`bad line amount: ${line.id}`);
  }

  const paid = new Map<string, number>();
  const unmatched: UnmatchedLine[] = [];
  for (const line of lines) {
    const refs = parseRefs(line.reference);
    if (refs.length === 0) {
      unmatched.push({ lineId: line.id, reason: 'no-reference' });
    } else if (refs.some((ref) => !amounts.has(ref))) {
      unmatched.push({ lineId: line.id, reason: 'unknown-invoice' });
    } else if (refs.some((ref) => paid.has(ref))) {
      unmatched.push({ lineId: line.id, reason: 'already-matched' });
    } else {
      const parts = allocate(line.amountCents, refs.map((ref) => amounts.get(ref) ?? 0));
      refs.forEach((ref, i) => paid.set(ref, parts[i] ?? 0));
    }
  }

  return {
    invoices: invoices.map((invoice) => {
      const paidCents = paid.get(invoice.id) ?? 0;
      return { invoiceId: invoice.id, amountCents: invoice.amountCents, paidCents, differenceCents: paidCents - invoice.amountCents, status: classify(invoice.amountCents, paidCents) };
    }),
    unmatched,
  };
}
