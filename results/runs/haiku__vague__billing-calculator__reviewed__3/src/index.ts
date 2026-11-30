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

/** Scale used for percentages: up to 6 decimal places are kept exactly. */
const PERCENT_PLACES = 6;
const PERCENT_SCALE = 10n ** BigInt(PERCENT_PLACES);
/** Denominator for a percentage applied to an amount: amount * pct / (100 * PERCENT_SCALE). */
const PERCENT_DENOMINATOR = 100n * PERCENT_SCALE;

/**
 * Converts a decimal number to an integer scaled by 10^places.
 * Throws RangeError if the number is not finite, negative, or has more
 * decimal places than `places` (so no precision is silently lost).
 */
function toScaledInteger(value: number, places: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  if (value < 0) {
    throw new RangeError(`${name} must not be negative`);
  }
  const scaled = value * 10 ** places;
  const rounded = Math.round(scaled);
  if (!Number.isSafeInteger(rounded)) {
    throw new RangeError(`${name} is too large to represent exactly`);
  }
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new RangeError(`${name} has more than ${places} decimal places`);
  }
  return BigInt(rounded);
}

/** Integer division of num/den rounding half up. Requires num >= 0 and den > 0. */
function divideRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)) {
    throw new RangeError('discountPercent must be a finite number');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = toScaledInteger(discountPercent, PERCENT_PLACES, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }
    const unitCents = toScaledInteger(item.unitPrice, 2, `${label}.unitPrice`);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const quantity = BigInt(item.quantity);

    const taxRate = item.taxRatePercent ?? 0;
    const taxScaled = toScaledInteger(taxRate, PERCENT_PLACES, `${label}.taxRatePercent`);

    // Everything below is exact integer arithmetic in cents / scaled percents.
    const lineSubtotal = unitCents * quantity;
    const lineDiscount = divideRoundHalfUp(lineSubtotal * discountScaled, PERCENT_DENOMINATOR);
    const lineNet = lineSubtotal - lineDiscount; // discount is applied before tax
    const lineTax = divideRoundHalfUp(lineNet * taxScaled, PERCENT_DENOMINATOR);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  const result = {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
  // Every returned amount must be exactly representable as a number.
  for (const [key, value] of Object.entries(result)) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${key} exceeds Number.MAX_SAFE_INTEGER cents`);
    }
  }
  return result;
}
