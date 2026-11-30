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

/** Dollars (at most 2 decimals) to integer cents, without float drift. */
function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

/** Percent (at most 2 decimals) to integer hundredths of a percent (basis points). */
function percentToBasisPoints(percent: number): number {
  return Math.round(percent * 100);
}

/**
 * Integer division of a non-negative numerator by a positive denominator,
 * rounding half up. Uses BigInt so no precision is lost.
 */
function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

/** amount (cents) × percent (basis points) / 10000, rounded half up to a whole cent. */
function applyPercent(amountCents: number, basisPoints: number): number {
  const result = roundHalfUpDiv(BigInt(amountCents) * BigInt(basisPoints), 10000n);
  return Number(result);
}

function assertValidItem(item: LineItem): void {
  const { unitPrice, quantity, taxRatePercent = 0 } = item;
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new RangeError(`unitPrice must be a finite non-negative number, got ${unitPrice}`);
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new RangeError(`quantity must be a positive integer, got ${quantity}`);
  }
  if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
    throw new RangeError(`taxRatePercent must be a finite non-negative number, got ${taxRatePercent}`);
  }
}

function assertValidDiscount(discountPercent: number): void {
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const { discountPercent = 0 } = options;
  assertValidDiscount(discountPercent);
  for (const item of items) {
    assertValidItem(item);
  }

  const discountBp = percentToBasisPoints(discountPercent);

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;

  for (const item of items) {
    const { unitPrice, quantity, taxRatePercent = 0 } = item;

    const lineSubtotal = dollarsToCents(unitPrice) * quantity;
    const lineDiscount = applyPercent(lineSubtotal, discountBp);
    const lineTax = applyPercent(lineSubtotal - lineDiscount, percentToBasisPoints(taxRatePercent));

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
