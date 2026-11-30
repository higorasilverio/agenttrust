// Plausible but wrong: does the math in float dollars, rounds the totals
// instead of each line, and does not validate the input.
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

const toCents = (dollars: number) => Math.round(dollars * 100);

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountRate = (options.discountPercent ?? 0) / 100;
  let subtotal = 0;
  let discount = 0;
  let tax = 0;

  for (const item of items) {
    const line = item.unitPrice * item.quantity;
    const lineDiscount = line * discountRate;
    subtotal += line;
    discount += lineDiscount;
    tax += (line - lineDiscount) * ((item.taxRatePercent ?? 0) / 100);
  }

  const subtotalCents = toCents(subtotal);
  const discountCents = toCents(discount);
  const taxCents = toCents(tax);
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
