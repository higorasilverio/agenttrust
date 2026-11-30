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

/** Percentages are stored as integers in ten-thousandths of a percent (4 decimal places). */
const PERCENT_SCALE = 10_000n;
/** Denominator for `cents * scaledPercent / (100 * PERCENT_SCALE)`. */
const PERCENT_DENOMINATOR = 100n * PERCENT_SCALE;

function hasAtMostDecimals(value: number, places: number): boolean {
  return Number(value.toFixed(places)) === value;
}

/** Divides a non-negative numerator by a positive denominator, rounding half up. */
function divideRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function toCents(unitPrice: number): bigint {
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new RangeError('unitPrice must be a finite, non-negative number');
  }
  if (!hasAtMostDecimals(unitPrice, 2)) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return BigInt(Math.round(unitPrice * 100));
}

/** Converts a percentage to an exact integer in ten-thousandths of a percent. */
function toScaledPercent(percent: number, name: string, max: number): bigint {
  if (!Number.isFinite(percent) || percent < 0 || percent > max) {
    const range = Number.isFinite(max) ? `from 0 to ${max}` : 'non-negative';
    throw new RangeError(`${name} must be a finite number ${range}`);
  }
  if (!hasAtMostDecimals(percent, 4)) {
    throw new RangeError(`${name} must have at most 4 decimal places`);
  }
  return BigInt(Math.round(percent * Number(PERCENT_SCALE)));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountScaled = toScaledPercent(options.discountPercent ?? 0, 'discountPercent', 100);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const unitCents = toCents(item.unitPrice);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxScaled = toScaledPercent(item.taxRatePercent ?? 0, 'taxRatePercent', Infinity);

    const lineCents = unitCents * BigInt(item.quantity);
    const lineDiscount = divideRoundHalfUp(lineCents * discountScaled, PERCENT_DENOMINATOR);
    const taxableCents = lineCents - lineDiscount;
    const lineTax = divideRoundHalfUp(taxableCents * taxScaled, PERCENT_DENOMINATOR);

    subtotal += lineCents;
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
