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
 * Converts a decimal number to an integer scaled by `scale`, rejecting
 * non-finite values, values outside [min, max], and values with more
 * decimal places than `scale` allows.
 */
function toScaledInteger(value: number, scale: number, min: number, max: number, name: string): bigint {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} out of range: ${value}`);
  }
  const scaled = Math.round(value * scale);
  if (scaled / scale !== value) {
    throw new RangeError(`${name} has too many decimal places: ${value}`);
  }
  return BigInt(scaled);
}

/** Integer division rounding half up (for non-negative numerator and positive denominator). */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/** Percentages are stored as integers in hundredths of a percent, e.g. 8.25% -> 825. */
const PERCENT_SCALE = 100;
const PERCENT_DENOMINATOR = 100n * 100n;

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountHundredths = toScaledInteger(options.discountPercent ?? 0, PERCENT_SCALE, 0, 100, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  for (const item of items) {
    const unitCents = toScaledInteger(item.unitPrice, 100, 0, Infinity, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError(`quantity must be a non-negative integer: ${item.quantity}`);
    }
    const taxHundredths = toScaledInteger(item.taxRatePercent ?? 0, PERCENT_SCALE, 0, 100, 'taxRatePercent');

    const lineCents = unitCents * BigInt(item.quantity);
    const lineDiscount = divRoundHalfUp(lineCents * discountHundredths, PERCENT_DENOMINATOR);
    const lineNet = lineCents - lineDiscount;
    const lineTax = divRoundHalfUp(lineNet * taxHundredths, PERCENT_DENOMINATOR);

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
