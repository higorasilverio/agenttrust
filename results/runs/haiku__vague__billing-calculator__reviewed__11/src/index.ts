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

/** Exact rational number (num / den), den > 0. Used to avoid binary floating point error. */
type Rational = { num: bigint; den: bigint };

/**
 * Converts a JS number to an exact rational using its shortest decimal representation
 * (e.g. 8.25 -> 825/100), so 0.1 is exactly one tenth, not the binary approximation.
 */
function toRational(value: number): Rational {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`Cannot represent ${value} exactly`);
  }
  const [, sign, intPart, fracPart = '', expPart = '0'] = match;
  const digits = BigInt(intPart + fracPart);
  const exp = Number(expPart) - fracPart.length;
  const scale = 10n ** BigInt(Math.abs(exp));
  const magnitude: Rational =
    exp >= 0 ? { num: digits * scale, den: 1n } : { num: digits, den: scale };
  return sign === '-' ? { num: -magnitude.num, den: magnitude.den } : magnitude;
}

function mul(a: Rational, b: Rational): Rational {
  return { num: a.num * b.num, den: a.den * b.den };
}

function div(a: Rational, b: Rational): Rational {
  return { num: a.num * b.den, den: a.den * b.num };
}

/** Rounds a non-negative rational to the nearest integer, halves going up. */
function roundHalfUp(r: Rational): bigint {
  return (2n * r.num + r.den) / (2n * r.den);
}

function isWholeCents(r: Rational): boolean {
  return (r.num * 100n) % r.den === 0n;
}

function assertNonNegativeFinite(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite number >= 0`);
  }
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options?.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)
      || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toRational(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;
    if (item === null || typeof item !== 'object') {
      throw new RangeError(`${label} must be an object`);
    }
    assertNonNegativeFinite(item.unitPrice, `${label}.unitPrice`);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be an integer >= 0`);
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    assertNonNegativeFinite(taxRatePercent, `${label}.taxRatePercent`);

    // Unit price in cents must be a whole number (at most 2 decimal places in dollars).
    const unitDollars = toRational(item.unitPrice);
    if (!isWholeCents(unitDollars)) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = (unitDollars.num * 100n) / unitDollars.den;

    // Line gross in whole cents.
    const grossCents = unitCents * BigInt(item.quantity);

    // Discount on this line, rounded half up to the cent.
    const lineDiscount = roundHalfUp(
      mul({ num: grossCents, den: 1n }, div(discountRate, { num: 100n, den: 1n })),
    );

    // Tax is charged on the discounted line, rounded half up to the cent per line.
    const lineNet = grossCents - lineDiscount;
    const lineTax = roundHalfUp(
      mul({ num: lineNet, den: 1n }, div(toRational(taxRatePercent), { num: 100n, den: 1n })),
    );

    subtotalCents += grossCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;
  const result = { subtotalCents, discountCents, taxCents, totalCents };
  for (const [key, value] of Object.entries(result)) {
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new RangeError(`${key} is too large to represent exactly`);
    }
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
