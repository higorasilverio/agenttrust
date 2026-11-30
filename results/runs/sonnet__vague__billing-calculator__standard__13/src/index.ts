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

function scaled(x: unknown, factor: number, name: string): number {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new RangeError(`${name} must be a finite number`);
  const r = Math.round(x * factor);
  if (Math.abs(x * factor - r) > 1e-6) throw new RangeError(`${name} has too many decimal places`);
  return r;
}

/** Integer division of non-negative bigints, rounding half up. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = scaled(options.discountPercent ?? 0, 10000, 'discountPercent');
  if (discount < 0 || discount > 1000000) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discounted = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaled(item.unitPrice, 100, 'unitPrice');
    if (price < 0) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 10000, 'taxRatePercent');
    if (rate < 0) throw new RangeError('taxRatePercent must not be negative');

    const gross = BigInt(price) * BigInt(q);
    const net = divRound(gross * BigInt(1000000 - discount), 1000000n);
    subtotal += gross;
    discounted += net;
    tax += divRound(net * BigInt(rate), 1000000n);
  }
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  if (subtotal + tax > max) throw new RangeError('amount too large');
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(subtotal - discounted),
    taxCents: Number(tax),
    totalCents: Number(discounted + tax),
  };
}
