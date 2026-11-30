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

/** Exact non-negative rational number n / d, with d > 0. */
type Rational = { n: bigint; d: bigint };

/**
 * Converts a finite, non-negative JS number to an exact rational using its
 * shortest round-trip decimal representation (so 8.25 becomes exactly 825/100).
 */
function toRational(value: number, name: string): Rational {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} is not a representable decimal`);
  }
  const intPart = match[1];
  const fracPart = match[2] ?? '';
  const exp = match[3] ? Number(match[3]) : 0;

  let n = BigInt(intPart + fracPart);
  let d = 10n ** BigInt(fracPart.length);
  if (exp >= 0) {
    n *= 10n ** BigInt(exp);
  } else {
    d *= 10n ** BigInt(-exp);
  }
  return { n, d };
}

/** Rounds a non-negative rational to the nearest integer, halves up. */
function roundHalfUp({ n, d }: Rational): bigint {
  return (2n * n + d) / (2n * d);
}

/** Multiplies a rational by an integer or rational. */
function mul(a: Rational, b: Rational): Rational {
  return { n: a.n * b.n, d: a.d * b.d };
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }

  // Only an omitted (undefined) value takes the default; null is invalid.
  const discountPercent = options.discountPercent === undefined ? 0 : options.discountPercent;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)) {
    throw new RangeError('discountPercent must be a finite number');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  // Discount as a fraction of 1: discountPercent / 100.
  const discountFraction = mul(toRational(discountPercent, 'discountPercent'), { n: 1n, d: 100n });

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  // Index loop (not forEach) so sparse-array holes are visited and rejected.
  for (let index = 0; index < items.length; index++) {
    const item = items[index] as LineItem | null | undefined;
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }

    // Unit price in cents must be a whole number (at most 2 decimal places in dollars).
    const priceCentsRational = mul(toRational(item.unitPrice, `${label}.unitPrice`), { n: 100n, d: 1n });
    if (priceCentsRational.n % priceCentsRational.d !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = priceCentsRational.n / priceCentsRational.d;

    // Quantity must be a whole, non-negative number.
    if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be an integer >= 0`);
    }
    const quantity = BigInt(item.quantity);

    const taxRatePercent = item.taxRatePercent === undefined ? 0 : item.taxRatePercent;
    if (typeof taxRatePercent !== 'number' || !Number.isFinite(taxRatePercent)) {
      throw new RangeError(`${label}.taxRatePercent must be a finite number`);
    }
    if (taxRatePercent < 0 || taxRatePercent > 100) {
      throw new RangeError(`${label}.taxRatePercent must be between 0 and 100`);
    }
    const taxFraction = mul(toRational(taxRatePercent, `${label}.taxRatePercent`), { n: 1n, d: 100n });

    // Line math, all in integer cents with exact rational rounding per line.
    const lineSubtotal = unitCents * quantity;
    const lineDiscount = roundHalfUp(mul({ n: lineSubtotal, d: 1n }, discountFraction));
    const lineNet = lineSubtotal - lineDiscount;
    const lineTax = roundHalfUp(mul({ n: lineNet, d: 1n }, taxFraction));

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  const toSafeNumber = (value: bigint, name: string): number => {
    const num = Number(value);
    if (!Number.isSafeInteger(num)) {
      throw new RangeError(`${name} exceeds the safe integer range`);
    }
    return num;
  };

  return {
    subtotalCents: toSafeNumber(subtotalCents, 'subtotalCents'),
    discountCents: toSafeNumber(discountCents, 'discountCents'),
    taxCents: toSafeNumber(taxCents, 'taxCents'),
    totalCents: toSafeNumber(totalCents, 'totalCents'),
  };
}
