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

/** Convert a finite number with at most `dp` decimals to an integer scaled by 10^dp. */
function scaled(value: unknown, dp: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  if (Number(value.toFixed(dp)) !== value) {
    throw new RangeError(`${name} has more than ${dp} decimal places`);
  }
  return BigInt(Math.round(value * 10 ** dp));
}

/** Round-half-up of num/den for non-negative num and positive den. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const discount = scaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discount < 0n || discount > 1000000n) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const price = scaled(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const gross = price * BigInt(q);
    // The discounted line amount is what gets rounded half up to the cent.
    const net = divRound(gross * (1000000n - discount), 1000000n);
    const lineDiscount = gross - net;
    subtotal += gross;
    discountTotal += lineDiscount;
    tax += divRound(net * rate, 1000000n);
  }

  const total = subtotal - discountTotal + tax;
  const out = [subtotal, discountTotal, tax, total].map(Number);
  if (!out.every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return { subtotalCents: out[0], discountCents: out[1], taxCents: out[2], totalCents: out[3] };
}
