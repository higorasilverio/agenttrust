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

const PERCENT_SCALE = 10_000; // percents are handled with up to 4 decimals
const PERCENT_DENOM = BigInt(PERCENT_SCALE * 100);

/** Convert a decimal number to an integer count of 1/scale units, or throw. */
function toScaled(value: unknown, scale: number, name: string, max = Infinity): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new RangeError(`${name} is out of range`);
  }
  const scaled = Math.round(value * scale);
  if (Math.abs(value * scale - scaled) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Integer division of non-negative n by positive d, rounding half up. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountScaled = toScaled(options?.discountPercent ?? 0, PERCENT_SCALE, 'discountPercent', 100);
  let subtotal = 0n;
  let net = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const price = toScaled(item.unitPrice, 100, 'unitPrice');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rateScaled = toScaled(item.taxRatePercent ?? 0, PERCENT_SCALE, 'taxRatePercent');
    const line = price * BigInt(item.quantity);
    // Discount applies to the line first; the discounted line is rounded half up.
    const lineNet = divRoundHalfUp(line * (PERCENT_DENOM - discountScaled), PERCENT_DENOM);
    subtotal += line;
    net += lineNet;
    tax += divRoundHalfUp(lineNet * rateScaled, PERCENT_DENOM);
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - net),
    taxCents: Number(tax),
    totalCents: Number(net + tax),
  };
}
