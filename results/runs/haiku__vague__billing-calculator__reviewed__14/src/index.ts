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

/** Percentages are accepted with up to this many decimal places. */
const PERCENT_DECIMALS = 6;
/** Denominator for `percent * 10^PERCENT_DECIMALS / 100` ratios. */
const PERCENT_DENOMINATOR = 10n ** BigInt(PERCENT_DECIMALS + 2);
/** Relative tolerance for float error when scaling a decimal to an integer. */
const TOLERANCE = 1e-9;

/**
 * Converts a decimal number into an exact integer scaled by 10^decimals.
 * Throws RangeError if the value has more significant decimals than allowed.
 */
function toScaledBigInt(value: number, decimals: number, name: string): bigint {
  const scaled = value * 10 ** decimals;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > TOLERANCE * Math.max(1, Math.abs(scaled))) {
    throw new RangeError(`${name} must have at most ${decimals} decimal places`);
  }
  if (!Number.isSafeInteger(rounded)) {
    throw new RangeError(`${name} is too large`);
  }
  return BigInt(rounded);
}

/** Converts an exact BigInt cent amount to a Number, refusing inexact results. */
function toExactNumber(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`${name} cannot be represented exactly`);
  }
  return Number(value);
}

/** Divides a non-negative numerator by a positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

function assertFiniteNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)) {
    throw new RangeError('discountPercent must be a finite number');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = toScaledBigInt(discountPercent, PERCENT_DECIMALS, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    assertFiniteNonNegative(item.unitPrice, `${label}.unitPrice`);
    if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be an integer >= 0`);
    }

    const taxRatePercent = item.taxRatePercent ?? 0;
    assertFiniteNonNegative(taxRatePercent, `${label}.taxRatePercent`);

    const unitCents = toScaledBigInt(item.unitPrice, 2, `${label}.unitPrice`);
    const taxScaled = toScaledBigInt(taxRatePercent, PERCENT_DECIMALS, `${label}.taxRatePercent`);

    const lineCents = unitCents * BigInt(item.quantity);
    // Each ratio is (percent / 100) = scaled / (10^PERCENT_DECIMALS * 100).
    const lineDiscount = divRoundHalfUp(lineCents * discountScaled, PERCENT_DENOMINATOR);
    const netCents = lineCents - lineDiscount;
    const lineTax = divRoundHalfUp(netCents * taxScaled, PERCENT_DENOMINATOR);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: toExactNumber(subtotalCents, 'subtotalCents'),
    discountCents: toExactNumber(discountCents, 'discountCents'),
    taxCents: toExactNumber(taxCents, 'taxCents'),
    totalCents: toExactNumber(totalCents, 'totalCents'),
  };
}
