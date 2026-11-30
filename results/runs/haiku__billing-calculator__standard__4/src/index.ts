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
 * Divides `num` by `den` (both non-negative BigInts) and rounds half up.
 * 0.5 rounds up, e.g. 22.5 -> 23, 22.4 -> 22.
 */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Converts a percent (at most 2 decimals) to integer hundredths of a percent. */
function percentToHundredths(percent: number): bigint {
  return BigInt(Math.round(percent * 100));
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
    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;

    assertNonNegativeFinite(unitPrice, 'unitPrice');
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }
    assertNonNegativeFinite(taxRatePercent, 'taxRatePercent');

    // All arithmetic below is in integers: cents, quantities, and hundredths of a percent.
    const unitCents = BigInt(Math.round(unitPrice * 100));
    const lineSubtotal = unitCents * BigInt(quantity);

    // discount = subtotal * discountPercent / 100, with percent in hundredths => / 10000
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountHundredths, 10000n);

    // tax = (subtotal - discount) * taxRatePercent / 100
    const taxedBase = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(taxedBase * percentToHundredths(taxRatePercent), 10000n);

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
