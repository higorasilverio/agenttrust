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

/** Converts dollars (≤ 2 decimals) to integer cents without float drift. */
function dollarsToCents(dollars: number): bigint {
  return BigInt(Math.round(dollars * 100));
}

/** Converts a percent (≤ 2 decimals) to integer hundredths of a percent. */
function percentToHundredths(percent: number): bigint {
  return BigInt(Math.round(percent * 100));
}

/**
 * Computes round(numerator / denominator) rounding half up.
 * Both operands must be non-negative.
 */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

function assertNonNegativeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;

  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be a finite number between 0 and 100');
  }

  const discountHundredths = percentToHundredths(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    assertNonNegativeFinite(item.unitPrice, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    assertNonNegativeFinite(taxRatePercent, 'taxRatePercent');

    const lineSubtotal = dollarsToCents(item.unitPrice) * BigInt(item.quantity);
    // subtotal * pct/100 = subtotal * hundredths / 10000
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountHundredths, 10000n);
    const taxable = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(taxable * percentToHundredths(taxRatePercent), 10000n);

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
