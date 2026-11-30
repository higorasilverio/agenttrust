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
 * Converts a non-negative decimal number with at most 2 decimal places into an
 * exact integer count of hundredths (cents for dollars, hundredths of a percent
 * for percentages). Throws RangeError for anything else.
 */
function exactHundredths(value: unknown, name: string, max: number): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  if (value < 0 || value > max) {
    throw new RangeError(`${name} must be between 0 and ${max}`);
  }
  const scaled = value * 100;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6 || !Number.isSafeInteger(rounded)) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  return BigInt(rounded);
}

/** Rounds numerator / denominator to the nearest integer, halves go up. Both must be >= 0 / > 0. */
function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is too large to represent exactly`);
  }
  return n;
}

/** Largest value whose hundredths still fit in a safe integer. */
const MAX_HUNDREDTHS_VALUE = Number.MAX_SAFE_INTEGER / 100;

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }

  // Discount as hundredths of a percent: 10% -> 1000, so fraction = value / 10000.
  const discountBp =
    options.discountPercent === undefined
      ? 0n
      : exactHundredths(options.discountPercent, 'discountPercent', 100);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  items.forEach((item, i) => {
    const label = `items[${i}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }

    // Price in whole cents, exact.
    const unitCents = exactHundredths(item.unitPrice, `${label}.unitPrice`, MAX_HUNDREDTHS_VALUE);

    if (typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const taxBp =
      item.taxRatePercent === undefined
        ? 0n
        : exactHundredths(item.taxRatePercent, `${label}.taxRatePercent`, MAX_HUNDREDTHS_VALUE);

    const lineSubtotal = unitCents * BigInt(item.quantity);

    // Discount applied to the line, rounded half up to the cent.
    const lineDiscount = roundHalfUpDiv(lineSubtotal * discountBp, 10000n);
    const netBeforeTax = lineSubtotal - lineDiscount;

    // Tax on the discounted line, rounded half up to the cent.
    const lineTax = roundHalfUpDiv(netBeforeTax * taxBp, 10000n);

    subtotal += lineSubtotal;
    discount += lineDiscount;
    tax += lineTax;
  });

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(discount, 'discountCents'),
    taxCents: toSafeNumber(tax, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
