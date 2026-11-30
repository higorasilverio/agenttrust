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

/** Exact non-negative rational number n/d (d > 0). */
type Fraction = { n: bigint; d: bigint };

/**
 * Converts a finite, non-negative JS number to an exact fraction using its
 * shortest decimal representation (so 8.25 becomes 825/100, not a binary approximation).
 */
function toFraction(x: number, name: string): Fraction {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(x));
  if (!m) {
    throw new RangeError(`${name} has an unsupported numeric format`);
  }
  const fractionDigits = m[2] ?? '';
  const exponent = m[3] ? Number(m[3]) : 0;
  const scale = fractionDigits.length - exponent; // value = digits / 10^scale
  let n = BigInt(m[1] + fractionDigits);
  let d = 1n;
  if (scale >= 0) {
    d = 10n ** BigInt(scale);
  } else {
    n *= 10n ** BigInt(-scale);
  }
  return { n, d };
}

/** Rounds num/den to the nearest integer, halves rounded up. num and den must be non-negative and den > 0. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Converts an exact integer to a number, refusing values that a JS number cannot hold exactly. */
function toExactNumber(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`${name} is outside the exactly representable range`);
  }
  return Number(value);
}

function validateQuantity(quantity: number): bigint {
  if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('quantity must be a non-negative integer');
  }
  return BigInt(quantity);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toFraction(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each item must be an object');
    }

    const price = toFraction(item.unitPrice, 'unitPrice');
    // The price must be a whole number of cents: price * 100 must be an integer.
    const priceCentsNumerator = price.n * 100n;
    if (priceCentsNumerator % price.d !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const unitCents = priceCentsNumerator / price.d;

    const quantity = validateQuantity(item.quantity);
    const lineGrossCents = unitCents * quantity;

    const taxRatePercent = item.taxRatePercent ?? 0;
    if (typeof taxRatePercent !== 'number' || !Number.isFinite(taxRatePercent) || taxRatePercent < 0 || taxRatePercent > 100) {
      throw new RangeError('taxRatePercent must be between 0 and 100');
    }
    const taxRate = toFraction(taxRatePercent, 'taxRatePercent');

    // Discount applied to the line before tax, rounded half up to the cent.
    const lineDiscountCents = roundHalfUp(lineGrossCents * discount.n, 100n * discount.d);
    const lineNetCents = lineGrossCents - lineDiscountCents;

    // Tax on the discounted line, rounded half up to the cent.
    const lineTaxCents = roundHalfUp(lineNetCents * taxRate.n, 100n * taxRate.d);

    subtotalCents += lineGrossCents;
    discountCents += lineDiscountCents;
    taxCents += lineTaxCents;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: toExactNumber(subtotalCents, 'subtotalCents'),
    discountCents: toExactNumber(discountCents, 'discountCents'),
    taxCents: toExactNumber(taxCents, 'taxCents'),
    totalCents: toExactNumber(totalCents, 'totalCents'),
  };
}
