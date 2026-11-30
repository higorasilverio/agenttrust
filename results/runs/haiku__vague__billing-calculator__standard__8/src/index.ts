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

/** Percentages are accepted with up to this many decimal places (1e-6 percent). */
const PERCENT_SCALE = 1_000_000n;

/**
 * Converts a percentage to an exact integer scaled by PERCENT_SCALE.
 * Throws RangeError if the value is not finite or has more precision than supported.
 */
function scalePercent(value: number, name: string): bigint {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = value * 1_000_000;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6 || !Number.isSafeInteger(rounded)) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(rounded);
}

/** Converts a dollar amount with at most 2 decimal places into integer cents. */
function dollarsToCents(value: number): bigint {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError('unitPrice must be a non-negative finite number');
  }
  const scaled = value * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6 || !Number.isSafeInteger(rounded)) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return BigInt(rounded);
}

/**
 * Computes numerator / denominator rounded half up to the nearest integer.
 * Inputs must be non-negative and denominator must be positive.
 */
function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function toSafeNumber(value: bigint): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError('Invoice amount exceeds safe integer range');
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = scalePercent(discountPercent, 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const unitCents = dollarsToCents(item.unitPrice);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const quantity = BigInt(item.quantity);

    const taxRatePercent = item.taxRatePercent ?? 0;
    if (taxRatePercent < 0) {
      throw new RangeError('taxRatePercent must be non-negative');
    }
    const taxScaled = scalePercent(taxRatePercent, 'taxRatePercent');

    const lineCents = unitCents * quantity;
    // Discount on the line, rounded half up to the cent.
    // lineCents * discount% = lineCents * discountScaled / (100 * PERCENT_SCALE)
    const lineDiscount = roundHalfUpDiv(lineCents * discountScaled, 100n * PERCENT_SCALE);
    const discountedCents = lineCents - lineDiscount;
    // Tax on the discounted line, rounded half up to the cent.
    const lineTax = roundHalfUpDiv(discountedCents * taxScaled, 100n * PERCENT_SCALE);

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(discount),
    taxCents: toSafeNumber(tax),
    totalCents: toSafeNumber(total),
  };
}
