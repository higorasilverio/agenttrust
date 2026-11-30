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

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountHundredths = toHundredths(discountPercent);
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    const taxRate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxRate) || taxRate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative finite number');
    }
    const lineSubtotal = toHundredths(item.unitPrice) * item.quantity;
    subtotalCents += lineSubtotal;
    const lineDiscount = percentOf(lineSubtotal, discountHundredths);
    discountCents += lineDiscount;
    taxCents += percentOf(lineSubtotal - lineDiscount, toHundredths(taxRate));
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}

/** cents * (percentHundredths / 100 / 100), rounded half up, using integer math. */
function percentOf(cents: number, percentHundredths: number): number {
  return Math.floor((2 * cents * percentHundredths + 10000) / 20000);
}

/** Converts a number with at most 2 decimals to an exact integer of hundredths. */
function toHundredths(value: number): number {
  return Math.round(value * 100);
}
