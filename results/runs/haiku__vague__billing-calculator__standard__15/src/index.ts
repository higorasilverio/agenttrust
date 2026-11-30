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

/** An exact rational number num/den with den > 0, using BigInt. */
type Rational = { num: bigint; den: bigint };

/**
 * Converts a finite JS number to an exact rational based on its shortest
 * round-trip decimal representation (so 8.25 becomes 825/100, not a binary approximation).
 */
function toRational(x: number): Rational {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!m) {
    throw new RangeError(`Cannot represent number: ${x}`);
  }
  const sign = m[1] === '-' ? -1n : 1n;
  const frac = m[3] ?? '';
  const mantissa = BigInt(m[2] + frac);
  const exp = (m[4] !== undefined ? Number(m[4]) : 0) - frac.length;
  if (exp >= 0) {
    return { num: sign * mantissa * 10n ** BigInt(exp), den: 1n };
  }
  return { num: sign * mantissa, den: 10n ** BigInt(-exp) };
}

/** Rounds num/den (den > 0, num >= 0) to the nearest integer, halves going up. */
function roundHalfUpDiv(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function assertFiniteNumber(value: unknown, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
}

function assertRange(value: number, name: string, min: number, max: number): void {
  if (value < min || value > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  }
}

/** Converts dollars to whole cents, requiring at most 2 decimal places. */
function dollarsToCents(dollars: number): bigint {
  const cents = toRational(dollars);
  const scaled = { num: cents.num * 100n, den: cents.den };
  if (scaled.num % scaled.den !== 0n) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return scaled.num / scaled.den;
}

function toSafeNumber(value: bigint, name: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new RangeError(`${name} is too large to represent exactly`);
  }
  return n;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  assertFiniteNumber(discountPercent, 'discountPercent');
  assertRange(discountPercent, 'discountPercent', 0, 100);
  const discount = toRational(discountPercent);

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  for (const item of items) {
    if (typeof item !== 'object' || item === null) {
      throw new RangeError('each item must be an object');
    }

    assertFiniteNumber(item.unitPrice, 'unitPrice');
    assertRange(item.unitPrice, 'unitPrice', 0, Number.MAX_SAFE_INTEGER);
    assertFiniteNumber(item.quantity, 'quantity');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }

    const taxRatePercent = item.taxRatePercent ?? 0;
    assertFiniteNumber(taxRatePercent, 'taxRatePercent');
    assertRange(taxRatePercent, 'taxRatePercent', 0, 100);
    const taxRate = toRational(taxRatePercent);

    // Line amounts in cents (exact integers).
    const lineSubtotal = dollarsToCents(item.unitPrice) * BigInt(item.quantity);

    // Discount: lineSubtotal * discountPercent / 100, rounded half up per line.
    const lineDiscount = roundHalfUpDiv(
      lineSubtotal * discount.num,
      discount.den * 100n,
    );
    const discountedLine = lineSubtotal - lineDiscount;

    // Tax: discountedLine * taxRatePercent / 100, rounded half up per line.
    const lineTax = roundHalfUpDiv(
      discountedLine * taxRate.num,
      taxRate.den * 100n,
    );

    subtotal += lineSubtotal;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  }

  const total = subtotal - discountTotal + taxTotal;

  return {
    subtotalCents: toSafeNumber(subtotal, 'subtotalCents'),
    discountCents: toSafeNumber(discountTotal, 'discountCents'),
    taxCents: toSafeNumber(taxTotal, 'taxCents'),
    totalCents: toSafeNumber(total, 'totalCents'),
  };
}
