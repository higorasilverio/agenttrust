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
 * Converts a decimal number into an exact scaled integer (e.g. 8.25 with
 * scale 2 -> 825n). Throws a RangeError if the value is not finite or has
 * more than `decimals` decimal places.
 */
function toScaled(value: number, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = value * 10 ** decimals;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new RangeError(`${name} must have at most ${decimals} decimal places`);
  }
  return BigInt(rounded);
}

/** Integer division rounding half up. Both arguments must be non-negative. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

/**
 * Converts an exact bigint result to a number. Throws a RangeError instead of
 * returning a value that cannot be represented exactly.
 */
function toSafeNumber(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`${name} exceeds the largest exactly representable cent amount`);
  }
  return Number(value);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent)) {
    throw new RangeError('discountPercent must be a finite number');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  // Percentages are kept as integers scaled by 100 (hundredths of a percent).
  const discountBp = toScaled(discountPercent, 2, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const [index, item] of items.entries()) {
    if (typeof item !== 'object' || item === null) {
      throw new RangeError(`items[${index}] must be an object`);
    }

    const { unitPrice, quantity } = item;
    const taxRatePercent = item.taxRatePercent ?? 0;
    const label = `items[${index}]`;

    if (typeof unitPrice !== 'number' || unitPrice < 0) {
      throw new RangeError(`${label}.unitPrice must be a non-negative number`);
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    if (typeof taxRatePercent !== 'number' || taxRatePercent < 0) {
      throw new RangeError(`${label}.taxRatePercent must be a non-negative number`);
    }

    const unitCents = toScaled(unitPrice, 2, `${label}.unitPrice`);
    const taxBp = toScaled(taxRatePercent, 2, `${label}.taxRatePercent`);

    // Line subtotal in cents (exact).
    const lineSubtotal = unitCents * BigInt(quantity);
    // Discount is applied to the line before tax, rounded half up per line.
    // Percent is in hundredths, so divide by 100 (percent) * 100 (bp scale).
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountBp, 10000n);
    const netLine = lineSubtotal - lineDiscount;
    // Tax on the discounted line, rounded half up per line.
    const lineTax = divRoundHalfUp(netLine * taxBp, 10000n);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: toSafeNumber(subtotalCents, 'subtotalCents'),
    discountCents: toSafeNumber(discountCents, 'discountCents'),
    taxCents: toSafeNumber(taxCents, 'taxCents'),
    totalCents: toSafeNumber(totalCents, 'totalCents'),
  };
}
