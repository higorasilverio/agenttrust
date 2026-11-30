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
const PERCENT_SCALE = 1_000_000n; // 10^6
/** Percent values are stored as integer millionths; a fraction is value / (100 * PERCENT_SCALE). */
const FRACTION_DENOMINATOR = 100n * PERCENT_SCALE;

/**
 * Converts a dollar amount with at most 2 decimal places into integer cents.
 * Throws RangeError if the value is not finite, negative, or has more precision.
 */
function dollarsToCents(value: number, name: string): bigint {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
  const scaled = value * 100;
  const cents = Math.round(scaled);
  if (Math.abs(scaled - cents) > 1e-6) {
    throw new RangeError(`${name} must have at most 2 decimal places`);
  }
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`${name} is too large`);
  }
  return BigInt(cents);
}

/**
 * Converts a percentage in [0, 100] into integer millionths of a percent.
 * Throws RangeError if the value is not finite, out of range, or has too many decimals.
 */
function percentToScaled(value: number, name: string): bigint {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError(`${name} must be between 0 and 100`);
  }
  const scaled = value * 1_000_000;
  const units = Math.round(scaled);
  if (Math.abs(scaled - units) > 1e-3) {
    throw new RangeError(`${name} must have at most 6 decimal places`);
  }
  return BigInt(units);
}

/**
 * Multiplies an integer amount of cents by a percentage (scaled millionths) and
 * rounds half up to the nearest cent. All inputs are non-negative.
 */
function percentOfCentsRoundHalfUp(cents: bigint, percentScaled: bigint): bigint {
  const numerator = cents * percentScaled;
  // round half up: floor((numerator + denominator/2) / denominator)
  return (2n * numerator + FRACTION_DENOMINATOR) / (2n * FRACTION_DENOMINATOR);
}

function requireQuantity(quantity: number): bigint {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('quantity must be a non-negative integer');
  }
  return BigInt(quantity);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number') {
    throw new RangeError('discountPercent must be a number');
  }
  const discountScaled = percentToScaled(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const unitCents = dollarsToCents(item.unitPrice, 'unitPrice');
    const quantity = requireQuantity(item.quantity);
    const taxRatePercent = item.taxRatePercent ?? 0;
    if (typeof taxRatePercent !== 'number') {
      throw new RangeError('taxRatePercent must be a number');
    }
    const taxScaled = percentToScaled(taxRatePercent, 'taxRatePercent');

    // Each line is rounded half up to the cent: discount first, then tax on the discounted amount.
    const lineSubtotal = unitCents * quantity;
    const lineDiscount = percentOfCentsRoundHalfUp(lineSubtotal, discountScaled);
    const lineNet = lineSubtotal - lineDiscount;
    const lineTax = percentOfCentsRoundHalfUp(lineNet, taxScaled);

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
