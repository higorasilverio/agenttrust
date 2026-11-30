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

/** Exact decimal -> BigInt scaled by 10^digits (input must have at most `digits` decimals). */
function scaled(n: unknown, digits: number, name: string): bigint {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const s = n.toFixed(digits);
  if (Math.abs(Number(s) - n) > 1e-9 * Math.max(1, n)) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(s.replace('.', ''));
}

/** Integer division rounding half up (non-negative values). */
function divRound(a: bigint, d: bigint): bigint {
  return (2n * a + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = scaled(options.discountPercent ?? 0, 4, 'discountPercent');
  if (discount > 1000000n) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaled(item.unitPrice, 2, 'unitPrice');
    const qty = scaled(item.quantity, 4, 'quantity');
    const rate = scaled(item.taxRatePercent ?? 0, 4, 'taxRatePercent');
    const line = divRound(price * qty, 10000n);
    const lineDiscount = divRound(line * discount, 1000000n);
    const net = line - lineDiscount;
    subtotal += line;
    discountTotal += lineDiscount;
    tax += divRound(net * rate, 1000000n);
  }
  const total = subtotal - discountTotal + tax;
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
  if (!Object.values(out).every(Number.isSafeInteger)) throw new RangeError('amount too large');
  return out;
}
