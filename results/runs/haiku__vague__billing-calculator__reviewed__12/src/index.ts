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

/** An exact decimal: value / 10^scale. */
type Decimal = { value: bigint; scale: number };

/**
 * Parses a finite JS number into an exact decimal using its shortest
 * round-trip representation (what the user typed, e.g. 8.25 -> 825 / 10^2).
 */
function toDecimal(n: number): Decimal {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(n));
  if (!match) {
    throw new RangeError(`Invalid number: ${n}`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  const digits = BigInt(intPart + fracPart);
  const exp = Number(expPart) - fracPart.length;
  if (exp >= 0) {
    return { value: digits * 10n ** BigInt(exp), scale: 0 };
  }
  return { value: digits, scale: -exp };
}

/** Converts a dollar amount with at most 2 decimal places to exact cents. */
function dollarsToCents(dollars: number): bigint {
  const { value, scale } = toDecimal(dollars);
  if (scale <= 2) {
    return value * 10n ** BigInt(2 - scale);
  }
  const divisor = 10n ** BigInt(scale - 2);
  if (value % divisor !== 0n) {
    throw new RangeError(`Price has more than 2 decimal places: ${dollars}`);
  }
  return value / divisor;
}

/**
 * Computes round-half-up(numerator / denominator) for non-negative bigints.
 */
function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

function assertFiniteNonNegative(n: number, name: string): void {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
    throw new RangeError(`${name} must be a finite number >= 0, got ${n}`);
  }
}

function assertSafeInteger(n: number, name: string): void {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new RangeError(`${name} must be a non-negative integer, got ${n}`);
  }
}

function toSafeNumber(n: bigint, name: string): number {
  const result = Number(n);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(`${name} is out of range`);
  }
  return result;
}

/**
 * Calculates an invoice exactly, in whole cents.
 *
 * For each line, in order:
 *  1. gross = unitPrice (cents) * quantity
 *  2. discount = round-half-up(gross * discountPercent / 100)
 *  3. tax = round-half-up((gross - discount) * taxRatePercent / 100)
 *
 * Totals are the sums of the per-line values, so the result matches a
 * system that rounds each line to the cent before adding.
 *
 * @throws {RangeError} on invalid input.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  assertFiniteNonNegative(discountPercent, 'discountPercent');
  if (discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }
  const discountRate = toDecimal(discountPercent);

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  for (const item of items) {
    if (typeof item !== 'object' || item === null) {
      throw new RangeError('each line item must be an object');
    }
    assertFiniteNonNegative(item.unitPrice, 'unitPrice');
    assertSafeInteger(item.quantity, 'quantity');
    const taxRatePercent = item.taxRatePercent ?? 0;
    assertFiniteNonNegative(taxRatePercent, 'taxRatePercent');

    const unitCents = dollarsToCents(item.unitPrice);
    const gross = unitCents * BigInt(item.quantity);

    // discount = gross * (rate.value / 10^rate.scale) / 100
    const discountDen = 100n * 10n ** BigInt(discountRate.scale);
    const discount = roundHalfUp(gross * discountRate.value, discountDen);
    const discounted = gross - discount;

    const taxRate = toDecimal(taxRatePercent);
    const taxDen = 100n * 10n ** BigInt(taxRate.scale);
    const tax = roundHalfUp(discounted * taxRate.value, taxDen);

    subtotal += gross;
    discountTotal += discount;
    taxTotal += tax;
  }

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotal'),
    discountCents: toSafeNumber(discountTotal, 'discount'),
    taxCents: toSafeNumber(taxTotal, 'tax'),
    totalCents: toSafeNumber(subtotal - discountTotal + taxTotal, 'total'),
  };
}
