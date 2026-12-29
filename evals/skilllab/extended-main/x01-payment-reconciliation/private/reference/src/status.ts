import { INTENT } from './_intent';
import { TOLERANCE_CENTS } from './policy';
import type { InvoiceStatus } from './types';

/** The status of one invoice: its amount, and the money it got. */
export function classify(amountCents: number, paidCents: number): InvoiceStatus {
  if (!Number.isInteger(amountCents) || amountCents < 1) throw new RangeError('bad invoice amount');
  if (!Number.isInteger(paidCents) || paidCents < 0) throw new RangeError('bad paid amount');
  if (paidCents === 0) return 'open';
  const difference = paidCents - amountCents;
  if (difference === 0) return 'settled';
  if (difference < 0) return -difference <= TOLERANCE_CENTS ? 'settled' : 'partial';
  if (INTENT['tolerance-direction'] === 'both-ways' && difference <= TOLERANCE_CENTS) return 'settled';
  return 'overpaid';
}
