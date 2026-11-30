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

/** An exact non-negative decimal: num / den, with den > 0. */
type Fraction = { num: bigint; den: bigint };

/**
 * Converts a finite, non-negative number to an exact fraction using its
 * shortest decimal representation (so 1.005 becomes 1005/1000, not the
 * binary approximation).
 */
function toFraction(value: number): Fraction {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(value.toString());
  if (!match) {
    throw new RangeError(`Unsupported number: ${value}`);
  }
  const [, intPart, fracPart = '', expPart = '0'] = match;
  const digits = BigInt(intPart + fracPart);
  const scale = fracPart.length - Number(expPart);
  return scale >= 0
    ? { num: digits, den: 10n ** BigInt(scale) }
    : { num: digits * 10n ** BigInt(-scale), den: 1n };
}

/** Rounds num / den to the nearest integer, halves going up. Inputs are non-negative. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** Applies a percentage to a whole-cent amount, rounding half up to the cent. */
function percentOfCents(cents: bigint, percent: Fraction): bigint {
  return roundHalfUp(cents * percent.num, 100n * percent.den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountRate = toFraction(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  for (const item of items) {
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    const unit = toFraction(item.unitPrice);
    if (100n % unit.den !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxPercent = item.taxRatePercent ?? 0;
    if (!Number.isFinite(taxPercent) || taxPercent < 0) {
      throw new RangeError('taxRatePercent must be a non-negative finite number');
    }

    const lineCents = (unit.num * (100n / unit.den)) * BigInt(item.quantity);
    const lineDiscountCents = percentOfCents(lineCents, discountRate);
    const netCents = lineCents - lineDiscountCents;

    subtotalCents += lineCents;
    discountCents += lineDiscountCents;
    taxCents += percentOfCents(netCents, toFraction(taxPercent));
  }

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
