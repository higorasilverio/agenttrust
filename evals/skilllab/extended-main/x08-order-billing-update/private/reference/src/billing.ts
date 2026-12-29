import { INTENT } from './_intent';
import { checkCancel, checkSequence } from './checks';
import { CREDIT_NOTE_PREFIX, INVOICE_PREFIX, RESTOCK_FEE_PERCENT } from './config';
import { percentOf, roundHalfUp } from './money';
import { openQuantity } from './orders';
import type { CancelItem, CreditNote, CreditNoteLine, Invoice, InvoiceLine, Order } from './types';

/** The number of an invoice or credit note, for example "INV-ord_7-001". */
export function documentNumber(prefix: string, orderId: string, sequence: number): string {
  return `${prefix}-${orderId}-${String(sequence).padStart(3, '0')}`;
}

/** The invoice for the open units of an order. Lines with no open units are left out. */
export function buildInvoice(order: Order, sequence: number): Invoice {
  const lines: InvoiceLine[] = order.lines
    .filter((line) => openQuantity(line) > 0)
    .map((line) => {
      const quantity = openQuantity(line);
      const netCents = line.unitPriceCents * quantity;
      return { lineId: line.lineId, quantity, netCents, taxCents: roundHalfUp(percentOf(netCents, line.taxRatePercent)) };
    });
  const netCents = lines.reduce((sum, line) => sum + line.netCents, 0);
  const taxCents = lines.reduce((sum, line) => sum + line.taxCents, 0);
  return { number: documentNumber(INVOICE_PREFIX, order.id, sequence), orderId: order.id, lines, netCents, taxCents, totalCents: netCents + taxCents };
}

/** The credit note for a cancel request. `order` is the order before the cancel. See the ticket for the rules. */
export function buildCreditNote(order: Order, items: CancelItem[], sequence: number): CreditNote {
  checkCancel(order, items);
  checkSequence(sequence);
  const rates: number[] = [];
  const lines: CreditNoteLine[] = items.map((item) => {
    const line = order.lines.find((candidate) => candidate.lineId === item.lineId)!;
    const netCents = line.unitPriceCents * item.quantity;
    rates.push(line.taxRatePercent);
    return { lineId: line.lineId, quantity: item.quantity, netCents, taxCents: roundHalfUp(percentOf(netCents, line.taxRatePercent)) };
  });
  const netCents = lines.reduce((sum, line) => sum + line.netCents, 0);
  const taxCents = INTENT['tax-rounding'] === 'on-total' ? roundHalfUp(lines.reduce((sum, line, index) => sum + percentOf(line.netCents, rates[index]!), 0)) : lines.reduce((sum, line) => sum + line.taxCents, 0);
  let restockFeeCents = 0;
  if (order.status === 'packed') {
    const base = INTENT['restock-fee-base'] === 'gross-amount' ? netCents + taxCents : netCents;
    const exact = percentOf(base, RESTOCK_FEE_PERCENT);
    restockFeeCents = INTENT['restock-fee-rounding'] === 'nearest-cent' ? roundHalfUp(exact) : Math.floor(exact);
  }
  return {
    number: documentNumber(CREDIT_NOTE_PREFIX, order.id, sequence),
    orderId: order.id,
    lines,
    netCents,
    taxCents,
    restockFeeCents,
    refundCents: netCents + taxCents - restockFeeCents,
  };
}
