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

/** Percentages are converted to integers scaled by 10^6 (e.g. 8.25% -> 8_250_000). */
const PERCENT_SCALE = 1_000_000n;

function invalid(message: string): never {
  throw new RangeError(message);
}

function checkFiniteNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    invalid(`${name} must be a finite number >= 0 (got ${String(value)})`);
  }
}

/** Converts dollars with at most 2 decimal places to integer cents. */
function dollarsToCents(dollars: number): bigint {
  checkFiniteNonNegative(dollars, 'unitPrice');
  const scaled = dollars * 100;
  const cents = Math.round(scaled);
  if (Math.abs(scaled - cents) > 1e-6) {
    invalid(`unitPrice must have at most 2 decimal places (got ${dollars})`);
  }
  return BigInt(cents);
}

function percentToScaled(percent: number, name: string, max: number): bigint {
  if (typeof percent !== 'number' || !Number.isFinite(percent) || percent < 0 || percent > max) {
    invalid(`${name} must be between 0 and ${max} (got ${String(percent)})`);
  }
  return BigInt(Math.round(percent * Number(PERCENT_SCALE)));
}

/**
 * Returns round-half-up(numerator / denominator) for non-negative integers.
 * Exact: uses integer arithmetic only.
 */
function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

/** Applies a scaled percentage to an amount in cents, rounding half up to the cent. */
function percentOfCents(amountCents: bigint, scaledPercent: bigint): bigint {
  // amount * (scaledPercent / PERCENT_SCALE) / 100
  return roundHalfUp(amountCents * scaledPercent, PERCENT_SCALE * 100n);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    invalid('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    invalid('options must be an object');
  }

  const discountPercent = options.discountPercent ?? 0;
  const scaledDiscount = percentToScaled(discountPercent, 'discountPercent', 100);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      invalid('each item must be an object');
    }
    const unitCents = dollarsToCents(item.unitPrice);
    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      invalid(`quantity must be an integer >= 0 (got ${String(quantity)})`);
    }
    const scaledTax = percentToScaled(item.taxRatePercent ?? 0, 'taxRatePercent', 100);

    // Per-line: subtotal, then discount (half up), then tax on the discounted amount (half up).
    const lineSubtotal = unitCents * BigInt(quantity);
    const lineDiscount = percentOfCents(lineSubtotal, scaledDiscount);
    const taxable = lineSubtotal - lineDiscount;
    const lineTax = percentOfCents(taxable, scaledTax);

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
