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
 * Converts a decimal value with at most 2 decimal places (dollars or percent)
 * into an exact integer scaled by 100 (cents or hundredths of a percent).
 */
function scaleByHundred(value: number): bigint {
  const scaled = Math.round(value * 100);
  if (!Number.isFinite(scaled)) {
    throw new RangeError(`Value is too large: ${value}`);
  }
  return BigInt(scaled);
}

/**
 * Integer division of a non-negative numerator by a positive denominator,
 * rounding half up (0.5 goes up). Pure bigint arithmetic, so no float error.
 */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function assertValidItem(item: LineItem): void {
  if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
    throw new RangeError(`unitPrice must be a finite non-negative number: ${item.unitPrice}`);
  }
  if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
    throw new RangeError(`quantity must be a positive integer: ${item.quantity}`);
  }
  const taxRate = item.taxRatePercent ?? 0;
  if (!Number.isFinite(taxRate) || taxRate < 0) {
    throw new RangeError(`taxRatePercent must be a finite non-negative number: ${taxRate}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100: ${discountPercent}`);
  }

  for (const item of items) {
    assertValidItem(item);
  }

  // Percent values in hundredths of a percent: 8.25% -> 825, so the divisor is 10000.
  const discountBp = scaleByHundred(discountPercent);
  const percentDivisor = 10000n;

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const unitCents = scaleByHundred(item.unitPrice);
    const taxBp = scaleByHundred(item.taxRatePercent ?? 0);

    const lineSubtotal = unitCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountBp, percentDivisor);
    const lineTaxable = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(lineTaxable * taxBp, percentDivisor);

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
