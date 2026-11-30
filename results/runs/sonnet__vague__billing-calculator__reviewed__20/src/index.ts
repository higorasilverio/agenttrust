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

/** Convert a decimal number to an exact integer scaled by 10^decimals; rejects extra precision. */
function scaled(x: unknown, decimals: number, name: string): bigint {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const f = 10 ** decimals;
  const r = Math.round(x * f);
  if (Math.abs(x * f - r) > 1e-9 * Math.max(1, r)) {
    throw new RangeError(`${name} has more than ${decimals} decimal places`);
  }
  if (!Number.isSafeInteger(r)) throw new RangeError(`${name} is too large`);
  return BigInt(r);
}

/** Round-half-up division for non-negative bigints. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('invalid options');
  // Percentages are held in thousandths of a percent (denominator 100 * 1000).
  const discRate = scaled(options.discountPercent ?? 0, 3, 'discountPercent');
  if (discRate > 100000n) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid item');
    const price = scaled(item.unitPrice, 2, 'unitPrice');
    if (typeof item.quantity !== 'number' || !Number.isSafeInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxRate = scaled(item.taxRatePercent ?? 0, 3, 'taxRatePercent');
    const line = price * BigInt(item.quantity);
    const lineDiscount = divRound(line * discRate, 100000n);
    const net = line - lineDiscount;
    subtotal += line;
    discount += lineDiscount;
    tax += divRound(net * taxRate, 100000n);
  }
  const out = {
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
