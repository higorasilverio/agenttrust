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

function scaled(value: unknown, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const f = 10 ** decimals;
  const s = Math.round(value * f);
  // s / f is the double nearest to the decimal s/10^decimals, so exact equality
  // holds iff value is that decimal (no tolerance, which would hide extra digits on large values).
  if (s / f !== value) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(s);
}

/** Round half up for non-negative num/den. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  // Percentages are held in 1/10000 of a percent (4 decimals allowed).
  const disc = scaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (disc < 0n || disc > 1000000n) throw new RangeError('discountPercent must be between 0 and 100');
  const PCT = 1000000n;

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaled(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = scaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const gross = price * BigInt(q);
    const lineDiscount = divRound(gross * disc, PCT);
    const net = gross - lineDiscount;
    subtotal += gross;
    discount += lineDiscount;
    tax += divRound(net * rate, PCT);
  }
  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('amount too large');
  }
  return out;
}
