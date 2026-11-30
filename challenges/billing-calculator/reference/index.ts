export type LineItem = {
  unitPrice: number;
  quantity: number;
  taxRatePercent?: number;
};

export type InvoiceOptions = {
  discountPercent?: number;
};

export type Invoice = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

/** cents × percent / 100, rounded half up, using integers only. */
function percentOf(cents: number, percent: number): number {
  const hundredths = Math.round(percent * 100); // 8.25% -> 825
  const scaled = cents * hundredths + 5000;
  return (scaled - (scaled % 10_000)) / 10_000;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  const invoice: Invoice = { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 };
  for (const item of items) {
    const taxRatePercent = item.taxRatePercent ?? 0;
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) throw new RangeError('unitPrice must be >= 0');
    if (!Number.isInteger(item.quantity) || item.quantity < 1) throw new RangeError('quantity must be a positive integer');
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) throw new RangeError('taxRatePercent must be >= 0');

    const subtotal = Math.round(item.unitPrice * 100) * item.quantity;
    const discount = percentOf(subtotal, discountPercent);
    const tax = percentOf(subtotal - discount, taxRatePercent);

    invoice.subtotalCents += subtotal;
    invoice.discountCents += discount;
    invoice.taxCents += tax;
  }
  invoice.totalCents = invoice.subtotalCents - invoice.discountCents + invoice.taxCents;
  return invoice;
}
