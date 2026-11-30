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

/** Percentages are carried with 4 decimal places (1 / 10^4 of a percent). */
const PERCENT_DECIMALS = 4;
/** Denominator for `value_scaled * percent_scaled / 100` with 4 decimal percents. */
const PERCENT_DENOMINATOR = 100n * 10n ** BigInt(PERCENT_DECIMALS);

/**
 * Converts a decimal number to an integer scaled by 10^decimals, rejecting
 * values that have more decimal places than allowed or are not finite.
 */
function toScaledInteger(value: number, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = value * 10 ** decimals;
  const rounded = Math.round(scaled);
  // Tolerance absorbs floating-point noise from the multiplication only.
  if (Math.abs(scaled - rounded) > 1e-4) {
    throw new RangeError(`${name} must have at most ${decimals} decimal places`);
  }
  return BigInt(rounded);
}

/** Integer division of non-negative numerator by positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function toPercentScaled(value: number | undefined, name: string, min: number, max: number): bigint {
  const v = value ?? 0;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  }
  return toScaledInteger(v, PERCENT_DECIMALS, name);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discountScaled = toPercentScaled(options.discountPercent, 'discountPercent', 0, 100);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  items.forEach((item, index) => {
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`items[${index}] must be an object`);
    }
    const unitCents = toScaledInteger(item.unitPrice, 2, `items[${index}].unitPrice`);
    if (unitCents < 0n) {
      throw new RangeError(`items[${index}].unitPrice must not be negative`);
    }
    if (
      typeof item.quantity !== 'number' ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 0
    ) {
      throw new RangeError(`items[${index}].quantity must be a non-negative integer`);
    }
    const rateScaled = toPercentScaled(
      item.taxRatePercent,
      `items[${index}].taxRatePercent`,
      0,
      100,
    );

    // All amounts are exact integers in cents; percentages are scaled by 10^4.
    const lineCents = unitCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(lineCents * discountScaled, PERCENT_DENOMINATOR);
    const netCents = lineCents - lineDiscount;
    const lineTax = divRoundHalfUp(netCents * rateScaled, PERCENT_DENOMINATOR);

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  });

  const total = subtotal - discount + tax;
  const result: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
  for (const [key, value] of Object.entries(result)) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${key} is out of the safe integer range`);
    }
  }
  return result;
}
