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

/** Tolerance used when checking that a decimal value is exactly representable at a given scale. */
const SCALE_EPSILON = 1e-6;

/**
 * Converts a decimal number to an integer at the given scale (e.g. dollars -> cents with scale 100).
 * Throws RangeError if the value is not finite, is out of range, or has more decimals than the scale allows.
 */
function toScaledInteger(value: unknown, scale: number, name: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  if (value < min || value > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  }
  const scaled = value * scale;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > SCALE_EPSILON) {
    throw new RangeError(`${name} must have at most ${Math.log10(scale)} decimal places`);
  }
  if (!Number.isSafeInteger(rounded)) {
    throw new RangeError(`${name} is too large`);
  }
  return rounded;
}

/** Divides a non-negative numerator by a positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  // Discount percent in hundredths of a percent: 0..10000.
  const discountBps = BigInt(
    toScaledInteger(options.discountPercent ?? 0, 100, 'discountPercent', 0, 100),
  );

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each line item must be an object');
    }

    const unitCents = toScaledInteger(item.unitPrice, 100, 'unitPrice', 0, Number.MAX_SAFE_INTEGER);
    if (!Number.isInteger(item.quantity) || item.quantity < 0 || !Number.isSafeInteger(item.quantity)) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    // Tax rate in hundredths of a percent.
    const taxBps = BigInt(
      toScaledInteger(item.taxRatePercent ?? 0, 100, 'taxRatePercent', 0, Number.MAX_SAFE_INTEGER),
    );

    const lineGross = BigInt(unitCents) * BigInt(item.quantity);
    // Each line: discount rounded half up to the cent, then tax on the discounted amount, rounded half up.
    const lineDiscount = divRoundHalfUp(lineGross * discountBps, 10000n);
    const lineAfterDiscount = lineGross - lineDiscount;
    const lineTax = divRoundHalfUp(lineAfterDiscount * taxBps, 10000n);

    subtotal += lineGross;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotal'),
    discountCents: toSafeNumber(discount, 'discount'),
    taxCents: toSafeNumber(tax, 'tax'),
    totalCents: toSafeNumber(total, 'total'),
  };
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is too large`);
  }
  return n;
}
