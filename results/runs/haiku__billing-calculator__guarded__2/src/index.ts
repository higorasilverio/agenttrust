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
 * Converts a decimal value with at most 2 decimal places into an integer
 * count of hundredths (cents for dollars, hundredths of a percent for percents).
 * Throws RangeError if the value has more than 2 decimal places.
 */
function toHundredths(value: number, name: string): bigint {
  const scaled = value * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return BigInt(rounded);
}

/** Integer division of a non-negative numerator by a positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function assertDiscount(discountPercent: number): void {
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be a finite number between 0 and 100');
  }
}

function assertTaxRate(taxRatePercent: number): void {
  if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
    throw new RangeError('taxRatePercent must be a finite number that is not negative');
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  assertDiscount(discountPercent);
  const discountHundredths = toHundredths(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError('unitPrice must be a finite number that is not negative');
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    assertTaxRate(taxRatePercent);

    const unitPriceCents = toHundredths(item.unitPrice, 'unitPrice');
    const taxHundredths = toHundredths(taxRatePercent, 'taxRatePercent');

    // Percent values are stored in hundredths, so divide by 100 * 100 = 10000.
    const lineSubtotal = unitPriceCents * BigInt(item.quantity);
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
