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
 * Exact value of a finite, non-negative number as written in its shortest
 * decimal form, so 8.25 becomes 825/100 and 0.1 becomes 1/10 (not the binary approximation).
 */
function toRational(value: number): Rational {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (match === null) {
    throw new RangeError(`value ${value} cannot be represented exactly`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  const digits = BigInt(intPart + fracPart);
  const exp = Number(expPart) - fracPart.length;
  return exp >= 0
    ? { n: digits * 10n ** BigInt(exp), d: 1n }
    : { n: digits, d: 10n ** BigInt(-exp) };
}

/** Rounds a non-negative rational to the nearest integer, halves going up. */
function roundHalfUp({ n, d }: Rational): bigint {
  return (2n * n + d) / (2n * d);
}

function requireFiniteNonNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
}

function toSafeNumber(value: bigint): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError('invoice amount is too large to represent in cents');
  }
  return result;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toRational(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    const taxRatePercent = item.taxRatePercent ?? 0;
    requireFiniteNonNegative(item.unitPrice, 'unitPrice');
    requireFiniteNonNegative(taxRatePercent, 'taxRatePercent');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }

    // unitPrice in cents must be a whole number (at most 2 decimal places in dollars).
    const unitCents = toRational(item.unitPrice);
    const unitCentsScaled = unitCents.n * 100n;
    if (unitCentsScaled % unitCents.d !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const lineCents = (unitCentsScaled / unitCents.d) * BigInt(item.quantity);

    const lineDiscount = roundHalfUp({
      n: lineCents * discountRate.n,
      d: discountRate.d * 100n,
    });
    const netCents = lineCents - lineDiscount;
    const taxRate = toRational(taxRatePercent);
    const lineTax = roundHalfUp({ n: netCents * taxRate.n, d: taxRate.d * 100n });

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(discount),
    taxCents: toSafeNumber(tax),
    totalCents: toSafeNumber(subtotal - discount + tax),
  };
}
