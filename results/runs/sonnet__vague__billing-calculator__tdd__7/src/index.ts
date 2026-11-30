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

const PERCENT_SCALE = 10_000; // percentages support up to 4 decimal places
const PERCENT_100 = 100 * PERCENT_SCALE;

/** Converts a finite, non-negative number to an exact integer at the given scale, or throws. */
function toScaled(value: unknown, scale: number, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${what} must be a non-negative finite number`);
  }
  const scaled = Math.round(value * scale);
  if (Math.abs(value * scale - scaled) > 1e-6 || !Number.isSafeInteger(scaled)) {
    throw new RangeError(`${what} has too many decimal places or is too large`);
  }
  return scaled;
}

/** Integer division rounding half up (non-negative operands). */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discount = toScaled(options?.discountPercent ?? 0, PERCENT_SCALE, 'discountPercent');
  if (discount > PERCENT_100) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discounted = 0n;
  let tax = 0n;
  for (const item of items) {
    const price = BigInt(toScaled(item?.unitPrice, 100, 'unitPrice'));
    const quantity = item?.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = BigInt(toScaled(item.taxRatePercent ?? 0, PERCENT_SCALE, 'taxRatePercent'));

    const gross = price * BigInt(quantity);
    const net = divRoundHalfUp(gross * BigInt(PERCENT_100 - discount), BigInt(PERCENT_100));
    const lineTax = divRoundHalfUp(net * rate, BigInt(PERCENT_100));
    subtotal += gross;
    discounted += net;
    tax += lineTax;
  }

  const result = {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - discounted),
    taxCents: Number(tax),
    totalCents: Number(discounted + tax),
  };
  for (const v of Object.values(result)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('invoice amount too large');
  }
  return result;
}
