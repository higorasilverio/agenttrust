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

const PCT_SCALE = 1_000_000; // percents are handled with up to 6 decimals

/** Converts a finite number to an exact integer count of 1/scale units, or throws. */
function toScaled(value: unknown, scale: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = Math.round(value * scale);
  if (Math.abs(value * scale - scaled) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Integer division rounding half up (non-negative operands). */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function toSafeNumber(n: bigint): number {
  if (n > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount too large');
  return Number(n);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const discountScaled = toScaled(options.discountPercent ?? 0, PCT_SCALE, 'discountPercent');
  const hundred = BigInt(100 * PCT_SCALE);
  if (discountScaled < 0n || discountScaled > hundred) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discounted = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 100, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaled(item.taxRatePercent ?? 0, PCT_SCALE, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const base = price * BigInt(item.quantity);
    const net = divRoundHalfUp(base * (hundred - discountScaled), hundred);
    const lineTax = divRoundHalfUp(net * rate, hundred);

    subtotal += base;
    discounted += net;
    tax += lineTax;
  }

  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(subtotal - discounted),
    taxCents: toSafeNumber(tax),
    totalCents: toSafeNumber(discounted + tax),
  };
}
