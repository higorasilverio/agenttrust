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

/** Exact rational number num/den, with den > 0. */
type Rational = { num: bigint; den: bigint };

/**
 * Converts a finite JS number to the exact decimal it was written as
 * (using its shortest round-trip representation), e.g. 8.25 -> 825/100.
 */
function toRational(value: number, name: string): Rational {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!m) {
    throw new RangeError(`${name} is not a valid number`);
  }
  const [, sign, intPart, frac = '', exp = '0'] = m;
  let num = BigInt(intPart + frac);
  let den = 1n;
  const e = Number(exp) - frac.length;
  if (e >= 0) {
    num *= 10n ** BigInt(e);
  } else {
    den = 10n ** BigInt(-e);
  }
  if (sign === '-') {
    num = -num;
  }
  return { num, den };
}

/** Rounds a non-negative rational n/d to the nearest integer, halves going up. */
function roundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function requireNonNegative(r: Rational, name: string): void {
  if (r.num < 0n) {
    throw new RangeError(`${name} must not be negative`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  const discountPercent = options.discountPercent ?? 0;
  const discount = toRational(discountPercent, 'discountPercent');
  if (discount.num < 0n || discount.num > 100n * discount.den) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  items.forEach((item, index) => {
    const label = `items[${index}]`;
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`${label} must be an object`);
    }

    // Unit price in dollars must be exact in whole cents (at most 2 decimals).
    const price = toRational(item.unitPrice, `${label}.unitPrice`);
    requireNonNegative(price, `${label}.unitPrice`);
    const priceInCents = price.num * 100n;
    if (priceInCents % price.den !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = priceInCents / price.den;

    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }

    const taxRate = toRational(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);
    requireNonNegative(taxRate, `${label}.taxRatePercent`);

    // Line amounts, all in whole cents.
    const lineCents = unitCents * BigInt(item.quantity);
    // Discount is applied to each line, rounded half up to the cent.
    const lineDiscount = roundHalfUp(lineCents * discount.num, 100n * discount.den);
    const discountedCents = lineCents - lineDiscount;
    // Tax is applied to the discounted line, rounded half up to the cent.
    const lineTax = roundHalfUp(discountedCents * taxRate.num, 100n * taxRate.den);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  });

  const totalCents = subtotalCents - discountCents + taxCents;
  const result = {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
  if (!Object.values(result).every(Number.isSafeInteger)) {
    throw new RangeError('invoice amounts exceed the safe integer range');
  }
  return result;
}
