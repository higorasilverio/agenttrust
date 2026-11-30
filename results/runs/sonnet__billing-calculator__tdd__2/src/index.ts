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

/** cents × (percent in hundredths of a percent) / 10000, rounded half up, integer math only. */
function percentOfHalfUp(cents: number, percentHundredths: number): number {
  return Math.floor((cents * percentHundredths + 5000) / 10000);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    const rate = item.taxRatePercent ?? 0;
    if (!Number.isFinite(rate) || rate < 0) {
      throw new RangeError('taxRatePercent must be a non-negative finite number');
    }
  }

  const discountHundredths = Math.round(discountPercent * 100);
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    const lineSubtotal = Math.round(item.unitPrice * 100) * item.quantity;
    const lineDiscount = percentOfHalfUp(lineSubtotal, discountHundredths);
    const taxHundredths = Math.round((item.taxRatePercent ?? 0) * 100);
    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += percentOfHalfUp(lineSubtotal - lineDiscount, taxHundredths);
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}
