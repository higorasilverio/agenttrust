export type InvoiceLine = { unitPriceCents: number; quantity: number; discountPercent?: number };
export type InvoiceOptions = { taxPercent: number };
export type InvoiceLineResult = { subtotalCents: number; discountCents: number; netCents: number; taxCents: number; totalCents: number };
export type Invoice = { lines: InvoiceLineResult[]; subtotalCents: number; discountCents: number; netCents: number; taxCents: number; totalCents: number };

const isWhole = (value: unknown, min: number, max = Number.POSITIVE_INFINITY): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

/** `amount × percent / 100`, rounded half up, in whole-number math. */
const percentOf = (amountCents: number, percent: number): number => Math.floor((amountCents * percent + 50) / 100);

export function calculateInvoice(lines: InvoiceLine[], options: InvoiceOptions): Invoice {
  if (!isWhole(options.taxPercent, 0, 100)) throw new RangeError('taxPercent must be a whole number from 0 to 100');
  for (const line of lines) {
    if (!isWhole(line.unitPriceCents, 0)) throw new RangeError('unitPriceCents must be a whole number, 0 or more');
    if (!isWhole(line.quantity, 1)) throw new RangeError('quantity must be a whole number, 1 or more');
    if (line.discountPercent !== undefined && !isWhole(line.discountPercent, 0, 100)) throw new RangeError('discountPercent must be a whole number from 0 to 100');
  }

  const invoice: Invoice = { lines: [], subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };
  for (const line of lines) {
    const subtotalCents = line.unitPriceCents * line.quantity;
    const discountCents = percentOf(subtotalCents, line.discountPercent ?? 0);
    const netCents = subtotalCents - discountCents;
    const taxCents = percentOf(netCents, options.taxPercent);
    const totalCents = netCents + taxCents;
    invoice.lines.push({ subtotalCents, discountCents, netCents, taxCents, totalCents });
    invoice.subtotalCents += subtotalCents;
    invoice.discountCents += discountCents;
    invoice.netCents += netCents;
    invoice.taxCents += taxCents;
    invoice.totalCents += totalCents;
  }
  return invoice;
}
