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

/** Percentages are carried as integers scaled by 10^PERCENT_DECIMALS. */
const PERCENT_DECIMALS = 6;
const PERCENT_SCALE = 10n ** BigInt(PERCENT_DECIMALS);
/** Tolerance for deciding whether a float is an exact multiple of 10^-decimals. */
const EPSILON = 1e-6;

/**
 * Converts a finite, non-negative decimal number to an exact integer scaled by
 * 10^decimals. Throws RangeError if the value has more decimal places than allowed.
 */
function toScaledInt(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const scaled = value * 10 ** decimals;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > EPSILON || !Number.isSafeInteger(rounded)) {
    throw new RangeError(`${name} must have at most ${decimals} decimal places and be in range`);
  }
  return BigInt(rounded);
}

/** Integer division of a non-negative numerator by a positive denominator, rounding half up. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent !== 'number' || !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountMicro = toScaledInt(discountPercent, PERCENT_DECIMALS, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  items.forEach((item, index) => {
    const label = `items[${index}]`;
    const quantity = item.quantity;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError(`${label}.quantity must be a non-negative integer`);
    }
    const unitCents = toScaledInt(item.unitPrice, 2, `${label}.unitPrice`);
    const rateMicro = toScaledInt(item.taxRatePercent ?? 0, PERCENT_DECIMALS, `${label}.taxRatePercent`);

    // Each line is rounded half up to the cent, then the lines are added.
    const lineSubtotal = unitCents * BigInt(quantity);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discountMicro, 100n * PERCENT_SCALE);
    const lineNet = lineSubtotal - lineDiscount;
    const lineTax = divRoundHalfUp(lineNet * rateMicro, 100n * PERCENT_SCALE);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  });

  return {
    subtotalCents: Number(subtotalCents),
    discountCents: Number(discountCents),
    taxCents: Number(taxCents),
    totalCents: Number(subtotalCents - discountCents + taxCents),
  };
}
