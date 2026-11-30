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

/** An exact decimal value: n / 10^e. */
type Decimal = { n: bigint; e: number };

/**
 * Converts a finite, non-negative JS number to an exact decimal using its
 * shortest round-trip representation (so 8.25 becomes 825 / 10^2, not a float).
 */
function toDecimal(x: number): Decimal {
  const [mantissa, expPart] = String(x).split('e');
  const exp = expPart === undefined ? 0 : Number(expPart);
  const [intPart, frac = ''] = mantissa.split('.');
  let n = BigInt(intPart + frac);
  let e = frac.length - exp;
  if (e < 0) {
    n *= 10n ** BigInt(-e);
    e = 0;
  }
  return { n, e };
}

/** Rounds num / den half up (away from zero for non-negative values). num >= 0, den > 0. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function requireFiniteNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (
    typeof discountPercent !== 'number' ||
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  ) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toDecimal(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each line item must be an object');
    }
    requireFiniteNonNegative(item.unitPrice, 'unitPrice');
    const price = toDecimal(item.unitPrice);
    if (price.e > 2) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be an integer >= 0');
    }

    const taxRatePercent = item.taxRatePercent ?? 0;
    requireFiniteNonNegative(taxRatePercent, 'taxRatePercent');
    const tax = toDecimal(taxRatePercent);

    // Whole cents: price has at most 2 decimals, so this is exact.
    const unitCents = price.n * 10n ** BigInt(2 - price.e);
    const grossCents = unitCents * BigInt(item.quantity);

    // Discount is applied to the line before tax, rounded half up per line.
    const lineDiscount = roundHalfUp(grossCents * discount.n, 100n * 10n ** BigInt(discount.e));
    const netCents = grossCents - lineDiscount;

    // Tax on the discounted line, rounded half up per line.
    const lineTax = roundHalfUp(netCents * tax.n, 100n * 10n ** BigInt(tax.e));

    subtotalCents += grossCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  // Refuse rather than return a silently rounded value that a JS number cannot hold exactly.
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  for (const v of [subtotalCents, discountCents, taxCents, totalCents]) {
    if (v > max) {
      throw new RangeError('invoice amount exceeds the exactly representable range');
    }
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
