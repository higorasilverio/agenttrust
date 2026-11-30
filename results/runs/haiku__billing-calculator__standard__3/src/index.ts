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

/** Converts a dollar amount (at most 2 decimals) to integer cents exactly. */
function dollarsToCents(dollars: number): bigint {
  return BigInt(Math.round(dollars * 100));
}

/** Converts a percent (at most 2 decimals) to integer hundredths of a percent. */
function percentToHundredths(percent: number): bigint {
  return BigInt(Math.round(percent * 100));
}

/**
 * Computes round(numerator / denominator) with halves rounded up.
 * Inputs are non-negative BigInts; denominator must be positive.
 */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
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
    const taxRatePercent = item.taxRatePercent ?? 0;

    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError('unitPrice must be a finite non-negative number');
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
      throw new RangeError('taxRatePercent must be a finite non-negative number');
    }

    const unitCents = dollarsToCents(item.unitPrice);
    const lineSubtotal = unitCents * BigInt(item.quantity);

    // Percent values are in hundredths, so divide by 10000 (100 * 100).
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountHundredths, 10000n);
    const taxableBase = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(taxableBase * percentToHundredths(taxRatePercent), 10000n);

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
