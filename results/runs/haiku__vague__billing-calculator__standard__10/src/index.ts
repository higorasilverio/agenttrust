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
 * shortest round-trip decimal representation (so 8.25 -> 825/100, not a float).
 */
function toFraction(value: number, name: string): Fraction {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const s = String(value);
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(s);
  if (!m) {
    throw new RangeError(`${name} has an unsupported format: ${s}`);
  }
  const fractionDigits = m[2] ?? '';
  const exponent = m[3] ? Number(m[3]) : 0;
  const scale = fractionDigits.length - exponent;
  let n = BigInt(m[1] + fractionDigits);
  let d = 1n;
  if (scale >= 0) {
    d = 10n ** BigInt(scale);
  } else {
    n *= 10n ** BigInt(-scale);
  }
  return { n, d };
}

/** Rounds a non-negative fraction a/b to the nearest integer, halves going up. */
function roundHalfUp(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toFraction(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a finite, non-negative number');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const price = toFraction(unitPrice, 'unitPrice');
    // Price in cents must be a whole number (at most 2 decimal places).
    const unitCentsNumerator = price.n * 100n;
    if (unitCentsNumerator % price.d !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const unitCents = unitCentsNumerator / price.d;

    const lineGross = unitCents * BigInt(quantity);
    subtotalCents += lineGross;

    // Discount per line, rounded half up to the cent: gross * pct / 100.
    const lineDiscount = roundHalfUp(lineGross * discount.n, 100n * discount.d);
    discountCents += lineDiscount;
    const discounted = lineGross - lineDiscount;

    // Tax per line on the discounted amount, rounded half up to the cent.
    const tax = toFraction(taxRatePercent, 'taxRatePercent');
    const lineTax = roundHalfUp(discounted * tax.n, 100n * tax.d);
    taxCents += lineTax;
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
