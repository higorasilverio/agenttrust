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

/** An exact non-negative rational number, num / den, with den > 0. */
type Fraction = { num: bigint; den: bigint };

/**
 * Converts a finite, non-negative JS number to an exact fraction using its
 * shortest decimal representation (so 8.25 becomes 825/100, not a binary approximation).
 */
function toFraction(value: number): Fraction {
  const [mantissa, exponentPart] = String(value).split('e');
  const exponent = exponentPart === undefined ? 0 : Number(exponentPart);
  const [intPart, fracPart = ''] = mantissa.split('.');
  const digits = BigInt(intPart + fracPart);
  const scale = fracPart.length - exponent;
  if (scale >= 0) {
    return { num: digits, den: 10n ** BigInt(scale) };
  }
  return { num: digits * 10n ** BigInt(-scale), den: 1n };
}

/** Rounds num / den to the nearest integer, with halves rounded up. Requires num >= 0, den > 0. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function requireNumberInRange(value: unknown, name: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number from ${min} to ${max}`);
  }
  return value;
}

function parseLine(item: LineItem): { subtotal: bigint; taxRate: Fraction } {
  if (typeof item !== 'object' || item === null) {
    throw new RangeError('each line item must be an object');
  }
  const price = requireNumberInRange(item.unitPrice, 'unitPrice', 0, Number.MAX_VALUE);
  const priceCents = toFraction(price);
  const scaledCents = priceCents.num * 100n;
  if (scaledCents % priceCents.den !== 0n) {
    throw new RangeError('unitPrice must have at most 2 decimal places');
  }

  const quantity = requireNumberInRange(item.quantity, 'quantity', 0, Number.MAX_SAFE_INTEGER);
  if (!Number.isInteger(quantity)) {
    throw new RangeError('quantity must be an integer');
  }

  const taxRatePercent = item.taxRatePercent === undefined
    ? 0
    : requireNumberInRange(item.taxRatePercent, 'taxRatePercent', 0, 100);

  return {
    subtotal: (scaledCents / priceCents.den) * BigInt(quantity),
    taxRate: toFraction(taxRatePercent),
  };
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  const discountPercent = options.discountPercent === undefined
    ? 0
    : requireNumberInRange(options.discountPercent, 'discountPercent', 0, 100);
  const discount = toFraction(discountPercent);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const { subtotal, taxRate } = parseLine(item);
    // Each line: discount is rounded to the cent, then tax is computed on the discounted amount.
    const lineDiscount = roundHalfUp(subtotal * discount.num, 100n * discount.den);
    const lineNet = subtotal - lineDiscount;
    const lineTax = roundHalfUp(lineNet * taxRate.num, 100n * taxRate.den);

    subtotalCents += subtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;
  const toSafeNumber = (value: bigint): number => {
    const result = Number(value);
    if (!Number.isSafeInteger(result)) {
      throw new RangeError('invoice amount exceeds the safe integer range');
    }
    return result;
  };

  return {
    subtotalCents: toSafeNumber(subtotalCents),
    discountCents: toSafeNumber(discountCents),
    taxCents: toSafeNumber(taxCents),
    totalCents: toSafeNumber(totalCents),
  };
}
