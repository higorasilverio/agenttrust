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

/**
 * Exact rational value: num / den, both non-negative BigInts, den > 0.
 * A JS number is interpreted as the decimal literal it prints as
 * (e.g. 8.25 -> 825/100), so binary floating-point error never leaks in.
 */
type Fraction = { num: bigint; den: bigint };

const DECIMAL_RE = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/;

function toFraction(value: number, name: string): Fraction {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  if (value < 0) {
    throw new RangeError(`${name} must not be negative`);
  }
  // String() yields the shortest round-tripping decimal, possibly in exponent form.
  const match = DECIMAL_RE.exec(String(value));
  if (!match) {
    throw new RangeError(`${name} is not a representable decimal`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  const digits = BigInt(intPart + fracPart);
  const exp = Number(expPart) - fracPart.length;
  if (exp >= 0) {
    return { num: digits * 10n ** BigInt(exp), den: 1n };
  }
  return { num: digits, den: 10n ** BigInt(-exp) };
}

/** Round a non-negative rational n/d to the nearest integer, ties going up. */
function roundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function toSafeNumber(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`${name} exceeds the safe integer range`);
  }
  return Number(value);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  const discount = toFraction(discountPercent, 'discountPercent');
  if (discount.num > 100n * discount.den) {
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

    // Price must be whole cents: unitPrice * 100 must be an integer.
    const price = toFraction(item.unitPrice, `${label}.unitPrice`);
    const priceCentsScaled = price.num * 100n;
    if (priceCentsScaled % price.den !== 0n) {
      throw new RangeError(`${label}.unitPrice must have at most 2 decimal places`);
    }
    const unitCents = priceCentsScaled / price.den;

    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const quantity = BigInt(item.quantity);

    const taxRate = toFraction(item.taxRatePercent ?? 0, `${label}.taxRatePercent`);

    // Line gross in cents (exact integer).
    const gross = unitCents * quantity;

    // Discount on this line, rounded half up to the cent.
    // discount = gross * (discountNum / discountDen) / 100
    const lineDiscount = roundHalfUp(gross * discount.num, discount.den * 100n);
    const discounted = gross - lineDiscount;

    // Tax on the discounted line, rounded half up to the cent.
    // tax = discounted * (rateNum / rateDen) / 100
    const lineTax = roundHalfUp(discounted * taxRate.num, taxRate.den * 100n);

    subtotalCents += gross;
    discountCents += lineDiscount;
    taxCents += lineTax;
  });

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: toSafeNumber(subtotalCents, 'subtotalCents'),
    discountCents: toSafeNumber(discountCents, 'discountCents'),
    taxCents: toSafeNumber(taxCents, 'taxCents'),
    totalCents: toSafeNumber(totalCents, 'totalCents'),
  };
}
