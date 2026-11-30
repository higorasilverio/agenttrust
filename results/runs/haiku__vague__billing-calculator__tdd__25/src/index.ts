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

/** Converts a value with at most 2 decimal places to an integer count of hundredths. */
function toHundredths(value: number, min: number, max: number, label: string): number {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${label} must be a finite number between ${min} and ${max}`);
  }
  const scaled = value * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new RangeError(`${label} must have at most 2 decimal places`);
  }
  return rounded;
}

/** Integer division of non-negative numbers, rounding half up. */
function divideRoundHalfUp(numerator: number, denominator: number): number {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  // Percentages are held as integer hundredths of a percent (100% = 10000).
  const discountRate = toHundredths(options.discountPercent ?? 0, 0, 100, 'discountPercent');

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;

  for (const item of items) {
    const unitCents = toHundredths(item.unitPrice, 0, Infinity, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRate = toHundredths(item.taxRatePercent ?? 0, 0, 100, 'taxRatePercent');

    const lineSubtotal = unitCents * item.quantity;
    const lineDiscount = divideRoundHalfUp(lineSubtotal * discountRate, 10000);
    const lineNet = lineSubtotal - lineDiscount;
    const lineTax = divideRoundHalfUp(lineNet * taxRate, 10000);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return {
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}
