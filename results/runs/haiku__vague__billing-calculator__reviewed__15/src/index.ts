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

/** Exact rational n/d (d > 0) derived from the decimal representation of a number. */
type Rational = { n: bigint; d: bigint };

function requireFiniteNonNegative(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
  return value;
}

/**
 * Converts a finite, non-negative number to an exact rational using its
 * shortest decimal representation (e.g. 8.25 -> 825/100), avoiding binary
 * floating-point error.
 */
function toRational(value: number): Rational {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value));
  if (!match) {
    throw new RangeError(`unsupported number: ${value}`);
  }
  const intPart = match[1];
  const fracPart = match[2] ?? '';
  const exp = Number(match[3] ?? '0') - fracPart.length;
  const digits = BigInt(intPart + fracPart);
  const ten = 10n;
  if (exp >= 0) {
    return { n: digits * ten ** BigInt(exp), d: 1n };
  }
  return { n: digits, d: ten ** BigInt(-exp) };
}

/** round(num / den) with ties rounded up (toward +infinity). Requires num >= 0, den > 0. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Converts dollars (at most 2 decimal places) to exact integer cents. */
function dollarsToCents(unitPrice: number): bigint {
  const { n, d } = toRational(requireFiniteNonNegative(unitPrice, 'unitPrice'));
  if (100n % d !== 0n) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }
  return n * (100n / d);
}

function parseQuantity(quantity: unknown): bigint {
  if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('quantity must be a non-negative integer');
  }
  return BigInt(quantity);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)
    || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toRational(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each item must be an object');
    }
    const unitCents = dollarsToCents(item.unitPrice);
    const quantity = parseQuantity(item.quantity);
    const taxRate = toRational(requireFiniteNonNegative(item.taxRatePercent ?? 0, 'taxRatePercent'));

    const gross = unitCents * quantity;
    // Discount applies to the line before tax, rounded half up per line.
    const lineDiscount = roundHalfUp(gross * discount.n, 100n * discount.d);
    const net = gross - lineDiscount;
    // Tax is computed on the discounted line, rounded half up per line.
    const lineTax = roundHalfUp(net * taxRate.n, 100n * taxRate.d);

    subtotalCents += gross;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  // Results are returned as JS numbers; anything beyond the safe-integer range
  // could not be represented exactly, so reject it rather than return a rounded value.
  const safeMax = BigInt(Number.MAX_SAFE_INTEGER);
  for (const cents of [subtotalCents, discountCents, taxCents, totalCents]) {
    if (cents > safeMax || cents < -safeMax) {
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
