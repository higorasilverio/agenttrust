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

/** Percentages are held as integers in units of 1e-4 percent (4 decimal places). */
const PERCENT_SCALE = 10_000n;
/** Percent scale times 100 (percent -> fraction). */
const FRACTION_DENOMINATOR = 100n * PERCENT_SCALE;
/** Tolerance used when checking that a float is an exact multiple of a decimal unit. */
const EPSILON = 1e-6;

function invalid(message: string): never {
  throw new RangeError(message);
}

/**
 * Converts a finite, non-negative decimal number into an integer count of
 * `1 / scale` units, rejecting values that have more precision than `scale` allows.
 */
function toScaledInteger(value: number, scale: number, name: string): bigint {
  if (!Number.isFinite(value) || value < 0) {
    invalid(`${name} must be a finite, non-negative number`);
  }
  const scaled = value * scale;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > EPSILON) {
    invalid(`${name} has more decimal places than supported`);
  }
  if (!Number.isSafeInteger(rounded)) {
    invalid(`${name} is too large`);
  }
  return BigInt(rounded);
}

/** Integer division rounding halves away from zero (inputs are non-negative). */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function toSafeNumber(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    invalid(`${name} exceeds the safe integer range`);
  }
  return Number(value);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    invalid('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    invalid('discountPercent must be between 0 and 100');
  }
  const discountScaled = toScaledInteger(discountPercent, Number(PERCENT_SCALE), 'discountPercent');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      invalid(`${label} must be an object`);
    }

    const unitCents = toScaledInteger(item.unitPrice, 100, `${label}.unitPrice`);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      invalid(`${label}.quantity must be a non-negative integer`);
    }
    const quantity = BigInt(item.quantity);

    const rateScaled = toScaledInteger(
      item.taxRatePercent ?? 0,
      Number(PERCENT_SCALE),
      `${label}.taxRatePercent`,
    );
    if (rateScaled > 100n * PERCENT_SCALE) {
      invalid(`${label}.taxRatePercent must not exceed 100`);
    }

    // Gross line amount in whole cents (exact: unit cents are integers).
    const grossCents = unitCents * quantity;

    // Discount applied to the line before tax, rounded half up to the cent.
    const discountedCents = divRoundHalfUp(
      grossCents * (FRACTION_DENOMINATOR - discountScaled),
      FRACTION_DENOMINATOR,
    );
    const lineDiscount = grossCents - discountedCents;

    // Tax on the discounted line, rounded half up to the cent.
    const lineTax = divRoundHalfUp(discountedCents * rateScaled, FRACTION_DENOMINATOR);

    subtotal += grossCents;
    discount += lineDiscount;
    tax += lineTax;
  }

  const total = subtotal - discount + tax;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(discount, 'discountCents'),
    taxCents: toSafeNumber(tax, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
