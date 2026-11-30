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
  const discountBp = percentToBasisPoints(options.discountPercent ?? 0, 100, 'discountPercent');
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError('unitPrice must be a finite number >= 0');
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    const taxBp = percentToBasisPoints(item.taxRatePercent ?? 0, Infinity, 'taxRatePercent');
    const subtotal = Math.round(item.unitPrice * 100) * item.quantity;
    const discount = percentOfHalfUp(subtotal, discountBp);
    const tax = percentOfHalfUp(subtotal - discount, taxBp);
    subtotalCents += subtotal;
    discountCents += discount;
    taxCents += tax;
  }
  return { subtotalCents, discountCents, taxCents, totalCents: subtotalCents - discountCents + taxCents };
}

/** Converts a percent with up to 2 decimals to integer hundredths of a percent. */
function percentToBasisPoints(percent: number, max: number, name: string): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > max) {
    throw new RangeError(`${name} out of range`);
  }
  return Math.round(percent * 100);
}

/** cents × basisPoints / 10000, rounded half up, using exact integer arithmetic. */
function percentOfHalfUp(cents: number, basisPoints: number): number {
  const numerator = BigInt(cents) * BigInt(basisPoints);
  return Number((numerator + 5000n) / 10000n);
}
