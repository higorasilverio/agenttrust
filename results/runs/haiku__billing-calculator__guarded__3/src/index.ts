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

/** Converts a value with at most 2 decimals (dollars or percent) into integer hundredths. */
function toHundredths(value: number): bigint {
  return BigInt(Math.round(value * 100));
}

/**
 * Rounds numerator / denominator to the nearest integer, with 0.5 going up.
 * Both arguments must be non-negative BigInts and denominator must be > 0.
 */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function assertNonNegativeFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0, got ${value}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be a finite number between 0 and 100, got ${discountPercent}`);
  }
  const discountHundredths = toHundredths(discountPercent); // percent * 100

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;

    assertNonNegativeFinite(unitPrice, 'unitPrice');
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new RangeError(`quantity must be a positive integer, got ${quantity}`);
    }
    assertNonNegativeFinite(taxRatePercent, 'taxRatePercent');

    const unitCents = BigInt(Math.round(unitPrice * 100));
    const taxHundredths = toHundredths(taxRatePercent);

    // Line values. Percent values are in hundredths, so divide by 10000 (100 * 100).
    const lineSubtotal = unitCents * BigInt(quantity);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountHundredths, 10000n);
    const lineTax = divRoundHalfUp((lineSubtotal - lineDiscount) * taxHundredths, 10000n);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
