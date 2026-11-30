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

/** Convert to integer units of 1/10^decimals, or throw RangeError if not exactly representable. */
function toScaled(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const scaled = Math.round(value * 10 ** decimals);
  if (Math.abs(scaled / 10 ** decimals - value) > 1e-9 * Math.max(1, Math.abs(value))) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Divide non-negative n by d, rounding half up. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = toScaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discount < 0n || discount > 1000000n) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discounted = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const line = price * BigInt(q);
    const net = divRound(line * (1000000n - discount), 1000000n);
    subtotal += line;
    discounted += net;
    tax += divRound(net * rate, 1000000n);
  }
  const toNum = (b: bigint): number => {
    if (b > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
    return Number(b);
  };
  return {
    subtotalCents: toNum(subtotal),
    discountCents: toNum(subtotal - discounted),
    taxCents: toNum(tax),
    totalCents: toNum(discounted + tax),
  };
}
