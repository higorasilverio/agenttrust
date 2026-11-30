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

function toHundredths(value: number): number {
  // Exact for values with at most 2 decimals: round away the float noise.
  return Math.round(value * 100);
}

/** round half up of (n * hundredthsPercent / 10000), all non-negative integers. */
function percentOf(n: number, hundredthsPercent: number): number {
  const num = BigInt(n) * BigInt(hundredthsPercent);
  const den = BigInt(10000);
  return Number((num * BigInt(2) + den) / (den * BigInt(2)));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountH = toHundredths(discountPercent);
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new RangeError('invalid unitPrice');
    if (!Number.isInteger(quantity) || quantity <= 0) throw new RangeError('invalid quantity');
    if (!Number.isFinite(taxRate) || taxRate < 0) throw new RangeError('invalid taxRatePercent');
    const subtotal = toHundredths(unitPrice) * quantity;
    const discount = percentOf(subtotal, discountH);
    const tax = percentOf(subtotal - discount, toHundredths(taxRate));
    subtotalCents += subtotal;
    discountCents += discount;
    taxCents += tax;
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
