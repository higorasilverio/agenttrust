export type LineItem = {
  /** Dollars, at most 2 decimal places. */
  unitPrice: number;
  quantity: number;
  /** Example: 8.25 means 8.25%. Default 0. */
  taxRatePercent?: number;
};

export type InvoiceOptions = {
  /** 0 to 100. Default 0. */
  discountPercent?: number;
};

export type Invoice = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

function divRoundHalfUp(n: number, d: number): number {
  const r = n % d;
  const q = (n - r) / d;
  return 2 * r >= d ? q + 1 : q;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountBp = Math.round(discountPercent * 100);
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new RangeError('invalid unitPrice');
    if (!Number.isInteger(quantity) || quantity <= 0) throw new RangeError('invalid quantity');
    if (!Number.isFinite(taxRate) || taxRate < 0) throw new RangeError('invalid taxRatePercent');
    const taxBp = Math.round(taxRate * 100);
    const subtotal = Math.round(unitPrice * 100) * quantity;
    const discount = divRoundHalfUp(subtotal * discountBp, 10000);
    const tax = divRoundHalfUp((subtotal - discount) * taxBp, 10000);
    subtotalCents += subtotal;
    discountCents += discount;
    taxCents += tax;
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
