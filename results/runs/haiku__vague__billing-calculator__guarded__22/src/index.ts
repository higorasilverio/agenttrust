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

/**
 * Converts a non-negative decimal number to an exact BigInt scaled by
 * 10^decimals. Throws RangeError if the value is not finite, is negative,
 * or has more than `decimals` decimal places.
 */
function toScaled(value: number, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const factor = 10 ** decimals;
  const scaled = value * factor;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new RangeError(`${name} must have at most ${decimals} decimal place(s)`);
  }
  return BigInt(rounded);
}

/** Integer division of a non-negative numerator by a positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  // Percentages are held in hundredths of a percent so that the arithmetic stays exact.
  const discountHundredths = toScaled(discountPercent, 2, 'discountPercent');
  if (discountHundredths > 10000n) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each item must be an object');
    }
    const unitPriceCents = toScaled(item.unitPrice, 2, 'unitPrice');
    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRateHundredths = toScaled(item.taxRatePercent ?? 0, 2, 'taxRatePercent');

    // Line amounts in cents (exact integers).
    const lineSubtotal = unitPriceCents * BigInt(quantity);
    // Discount is applied per line, rounded half up to the cent.
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountHundredths, 10000n);
    const lineNet = lineSubtotal - lineDiscount;
    // Tax is applied to the discounted line, rounded half up to the cent.
    const lineTax = divRoundHalfUp(lineNet * taxRateHundredths, 10000n);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
