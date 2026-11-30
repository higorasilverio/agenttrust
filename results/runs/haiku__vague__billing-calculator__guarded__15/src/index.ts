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

/** An exact non-negative decimal: value = num / scale, where scale is a power of 10. */
type Fraction = { num: bigint; scale: bigint };

/**
 * Converts a finite, non-negative JS number into an exact fraction using its
 * shortest decimal representation (so 8.25 becomes 825/100, not a binary approximation).
 */
function toFraction(value: unknown, name: string, maxDecimals: number): Fraction {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const text = String(value);
  if (/e/i.test(text)) {
    throw new RangeError(`${name} is not a plain decimal number`);
  }
  const [intPart, fracPart = ''] = text.split('.');
  if (fracPart.length > maxDecimals) {
    throw new RangeError(`${name} may have at most ${maxDecimals} decimal places`);
  }
  return {
    num: BigInt(intPart + fracPart),
    scale: 10n ** BigInt(fracPart.length),
  };
}

/** Rounds num/den to the nearest integer, with halves rounded up. Requires num >= 0 and den > 0. */
function roundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discount = toFraction(options.discountPercent ?? 0, 'discountPercent', 4);
  if (discount.num > 100n * discount.scale) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    const label = `items[${index}]`;

    const price = toFraction(item.unitPrice, `${label}.unitPrice`, 2);
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const tax = toFraction(item.taxRatePercent ?? 0, `${label}.taxRatePercent`, 4);

    // unitPrice has at most 2 decimals, so price.scale divides 100 exactly.
    const unitCents = price.num * (100n / price.scale);
    const grossCents = unitCents * BigInt(item.quantity);

    // Discount on this line, rounded half up to the cent.
    const lineDiscount = roundHalfUp(grossCents * discount.num, 100n * discount.scale);
    const netCents = grossCents - lineDiscount;

    // Tax on the discounted line, rounded half up to the cent.
    const lineTax = roundHalfUp(netCents * tax.num, 100n * tax.scale);

    subtotalCents += grossCents;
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
