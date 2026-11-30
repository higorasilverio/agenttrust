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
type Fraction = { n: bigint; d: bigint };

/**
 * Converts a finite JS number to an exact fraction using its shortest
 * decimal representation (so 8.25 becomes 825/100, not a binary approximation).
 */
function toFraction(x: number, name: string): Fraction {
  if (typeof x !== 'number' || !Number.isFinite(x)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(x));
  if (!m) {
    throw new RangeError(`${name} is not a valid decimal number`);
  }
  const sign = m[1];
  const intPart = m[2];
  const fracPart = m[3] ?? '';
  const exp = Number(m[4] ?? '0') - fracPart.length;
  let n = BigInt(intPart + fracPart);
  let d = 1n;
  if (exp >= 0) {
    n *= 10n ** BigInt(exp);
  } else {
    d = 10n ** BigInt(-exp);
  }
  if (sign === '-') {
    n = -n;
  }
  return { n, d };
}

/** Rounds a non-negative fraction to the nearest integer, halves going up. */
function roundHalfUp(f: Fraction): bigint {
  if (f.n < 0n) {
    throw new RangeError('internal: roundHalfUp expects a non-negative value');
  }
  return (2n * f.n + f.d) / (2n * f.d);
}

/** Multiplies a fraction by a percentage, returning the exact result of value * percent / 100. */
function percentOf(valueCents: bigint, percent: Fraction): Fraction {
  return { n: valueCents * percent.n, d: percent.d * 100n };
}

function validatePercent(value: number | undefined, name: string, min: number, max: number): Fraction {
  const v = value ?? 0;
  const f = toFraction(v, name);
  if (v < min || v > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  }
  return f;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  const discount = validatePercent(options.discountPercent, 'discountPercent', 0, 100);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [i, item] of items.entries()) {
    const label = `items[${i}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }
    if (typeof item.unitPrice !== 'number' || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError(`${label}.unitPrice must be a non-negative finite number`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const tax = validatePercent(item.taxRatePercent, `${label}.taxRatePercent`, 0, Number.POSITIVE_INFINITY);

    // Price in cents must be a whole number (at most 2 decimal places in dollars).
    const priceCentsFrac = toFraction(item.unitPrice, `${label}.unitPrice`);
    const priceCentsScaled = { n: priceCentsFrac.n * 100n, d: priceCentsFrac.d };
    if (priceCentsScaled.n % priceCentsScaled.d !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = priceCentsScaled.n / priceCentsScaled.d;

    const lineCents = unitCents * BigInt(item.quantity);
    const lineDiscount = roundHalfUp(percentOf(lineCents, discount));
    const netCents = lineCents - lineDiscount;
    const lineTax = roundHalfUp(percentOf(netCents, tax));

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  // Invoice fields are JS numbers, which only hold integers exactly up to 2^53 - 1.
  // Returning a rounded value would silently break the "exact whole cents" requirement,
  // so refuse amounts that cannot be represented.
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  for (const [name, value] of [
    ['subtotalCents', subtotalCents],
    ['discountCents', discountCents],
    ['taxCents', taxCents],
    ['totalCents', totalCents],
  ] as const) {
    if (value > max || value < -max) {
      throw new RangeError(`${name} exceeds the exact range of a JS number`);
    }
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
