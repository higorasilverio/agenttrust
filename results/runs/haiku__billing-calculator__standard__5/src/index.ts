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

/** Converts a dollar amount with at most 2 decimals to integer cents. */
function dollarsToCents(dollars: number): bigint {
  return BigInt(Math.round(dollars * 100));
}

/** Converts a percent with at most 2 decimals to integer hundredths of a percent. */
function percentToHundredths(percent: number): bigint {
  return BigInt(Math.round(percent * 100));
}

/**
 * Integer division of a non-negative numerator by a positive denominator,
 * rounding half up (0.5 goes up).
 */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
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

function assertValidOptions(options: InvoiceOptions): void {
  const { discountPercent = 0 } = options;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be a finite number between 0 and 100, got ${discountPercent}`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  assertValidOptions(options);
  for (const item of items) {
    assertValidItem(item);
  }

  const discountHundredths = percentToHundredths(options.discountPercent ?? 0);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const lineSubtotal = dollarsToCents(item.unitPrice) * BigInt(item.quantity);
    // percent in hundredths => divide by 10000 to get a fraction of cents
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountHundredths, 10000n);
    const taxable = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(
      taxable * percentToHundredths(item.taxRatePercent ?? 0),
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
