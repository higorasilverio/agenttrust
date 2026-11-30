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
 * Splits a non-negative finite number into an exact decimal: value / 10^scale.
 * Uses the shortest decimal representation of the number, so 8.25 -> { value: 825n, scale: 2 }.
 */
function parseDecimal(n: number, name: string): { value: bigint; scale: number } {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const s = String(n);
  if (s.includes('e')) {
    throw new RangeError(`${name} is outside the supported decimal range`);
  }
  const [intPart, frac = ''] = s.split('.');
  return { value: BigInt(intPart + frac), scale: frac.length };
}

/** Integer division of non-negative num/den, rounding half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !(discountPercent >= 0 && discountPercent <= 100)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = parseDecimal(discountPercent, 'discountPercent');
  // Percent fraction denominator: 100 * 10^discount.scale
  const discountDen = 100n * 10n ** BigInt(discount.scale);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') {
      throw new RangeError('each item must be an object');
    }

    const price = parseDecimal(item.unitPrice, 'unitPrice');
    if (price.scale > 2) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const unitCents = price.value * 10n ** BigInt(2 - price.scale);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }

    const lineCents = unitCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(lineCents * discount.value, discountDen);
    const discountedCents = lineCents - lineDiscount;

    const rate = parseDecimal(item.taxRatePercent ?? 0, 'taxRatePercent');
    const taxDen = 100n * 10n ** BigInt(rate.scale);
    const lineTax = divRoundHalfUp(discountedCents * rate.value, taxDen);

    subtotalCents += lineCents;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(totalCents),
  };
}
