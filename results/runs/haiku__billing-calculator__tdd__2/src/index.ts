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

/** Dollars (at most 2 decimal places) to integer cents. */
function dollarsToCents(dollars: number): bigint {
  return BigInt(Math.round(dollars * 100));
}

/** Percent (at most 2 decimal places) to integer hundredths of a percent. */
function percentToHundredths(percent: number): bigint {
  return BigInt(Math.round(percent * 100));
}

/** Integer division of non-negative values, rounding half up. */
function divideRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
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
  const discountRate = percentToHundredths(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const taxRatePercent = item.taxRatePercent ?? 0;
    assertNonNegativeFinite(item.unitPrice, 'unitPrice');
    assertNonNegativeFinite(taxRatePercent, 'taxRatePercent');
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError('quantity must be a positive integer');
    }

    const lineSubtotal = dollarsToCents(item.unitPrice) * BigInt(item.quantity);
    const lineDiscount = divideRoundHalfUp(lineSubtotal * discountRate, 10000n);
    const lineTax = divideRoundHalfUp(
      (lineSubtotal - lineDiscount) * percentToHundredths(taxRatePercent),
      10000n,
    );

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
