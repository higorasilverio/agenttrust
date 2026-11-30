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

/** Exact rational number n / d with d > 0. */
type Rational = { n: bigint; d: bigint };

/**
 * Converts a finite, non-negative number into an exact rational.
 * Uses the shortest decimal representation (String(x)), so 8.25 becomes 825/100
 * rather than the binary float approximation.
 */
function toRational(value: number, name: string): Rational {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} is not a representable number`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  let n = BigInt(intPart + fracPart);
  let d = 10n ** BigInt(fracPart.length);
  const exp = Number(expPart);
  if (exp >= 0) {
    n *= 10n ** BigInt(exp);
  } else {
    d *= 10n ** BigInt(-exp);
  }
  return { n, d };
}

/** Rounds a non-negative rational to the nearest integer, halves going up. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Returns `value` when it is present, `fallback` only when it is undefined (absent). */
function orDefault<T>(value: T | undefined, fallback: T): T {
  return value === undefined ? fallback : value;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  const discount = toRational(orDefault(options.discountPercent, 0), 'discountPercent');
  if (discount.n > 100n * discount.d) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each item must be an object');
    }

    // unitPrice in cents must be a whole number (at most 2 decimal places).
    const price = toRational(item.unitPrice, 'unitPrice');
    const unitCentsNum = price.n * 100n;
    if (unitCentsNum % price.d !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const unitCents = unitCentsNum / price.d;

    const qty = toRational(item.quantity, 'quantity');
    const rate = toRational(orDefault(item.taxRatePercent, 0), 'taxRatePercent');

    // Line gross in whole cents, rounded half up.
    const grossCents = roundHalfUp(unitCents * qty.n, qty.d);

    // Discount applied to the line before tax: grossCents * discount / 100.
    const lineDiscount = roundHalfUp(grossCents * discount.n, discount.d * 100n);
    const netCents = grossCents - lineDiscount;

    // Tax on the discounted line: netCents * rate / 100.
    const lineTax = roundHalfUp(netCents * rate.n, rate.d * 100n);

    subtotalCents += grossCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
