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

/** Exact rational number num/den (den > 0). */
type Rational = { num: bigint; den: bigint };

/**
 * Converts a finite JS number to an exact rational using its shortest
 * round-trip decimal representation (e.g. 8.25 -> 825/100), avoiding
 * binary floating-point error.
 */
function toRational(n: number): Rational {
  if (!Number.isFinite(n)) {
    throw new RangeError(`Expected a finite number, got ${n}`);
  }
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(n));
  if (!m) {
    throw new RangeError(`Cannot parse number ${n}`);
  }
  const sign = m[1] === '-' ? -1n : 1n;
  const fraction = m[3] ?? '';
  const exponent = m[4] ? parseInt(m[4], 10) : 0;
  let digits = BigInt(m[2] + fraction);
  let scale = fraction.length - exponent; // value = digits / 10^scale
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { num: sign * digits, den: 10n ** BigInt(scale) };
}

/** Rounds a non-negative rational p/q to the nearest integer, halves up. */
function roundHalfUp(p: bigint, q: bigint): bigint {
  return (2n * p + q) / (2n * q);
}

/** Returns `percent` % of `cents`, rounded half up to a whole cent. */
function percentOfCents(cents: bigint, percent: Rational): bigint {
  return roundHalfUp(cents * percent.num, percent.den * 100n);
}

function assertNonNegativeNumber(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0, got ${value}`);
  }
}

function unitPriceToCents(unitPrice: number): bigint {
  assertNonNegativeNumber(unitPrice, 'unitPrice');
  const { num, den } = toRational(unitPrice);
  const scaled = num * 100n;
  if (scaled % den !== 0n) {
    throw new RangeError(`unitPrice must have at most 2 decimal places, got ${unitPrice}`);
  }
  return scaled / den;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError(`discountPercent must be between 0 and 100, got ${discountPercent}`);
  }
  const discountRate = toRational(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const unitCents = unitPriceToCents(item.unitPrice);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`quantity must be a non-negative integer, got ${item.quantity}`);
    }
    const taxRatePercent = item.taxRatePercent ?? 0;
    assertNonNegativeNumber(taxRatePercent, 'taxRatePercent');

    // Each line: subtotal -> discount (before tax) -> tax, each rounded half up per line.
    const lineCents = unitCents * BigInt(item.quantity);
    const lineDiscount = percentOfCents(lineCents, discountRate);
    const taxableCents = lineCents - lineDiscount;
    const lineTax = percentOfCents(taxableCents, toRational(taxRatePercent));

    subtotalCents += lineCents;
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
